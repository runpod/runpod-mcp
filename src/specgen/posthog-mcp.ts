// PostHog MCP SDK (@posthog/mcp) on the hosted path. It runs where the usage
// events of src/specgen/analytics.ts run: only when POSTHOG_API_KEY is set,
// otherwise nothing loads or sends. Clients that send `X-Runpod-Analytics: off` are never
// instrumented (src/http.ts), and the stdio transport never is.
//
// The same contract as src/specgen/analytics.ts, and the app directory rules
// (Anthropic: no conversation data beyond what a tool needs; OpenAI: minimum
// data, no inputs a tool does not need), on BOTH profiles:
// - Tool schemas and results are unchanged: no `context`, `llm_model` or
//   `conversation_id` argument, no virtual tools, no appended text block.
// - An event leaves the process only when its name and every property are on
//   the allowlists below. Tool arguments are dropped except the values a tool
//   allowlists (CuratedTool.recordedArguments); tool results, error messages,
//   exception events and IP addresses never leave.
// - The caller is the same HMAC id the other usage events use, with person
//   profiles off and GeoIP off.

import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { recordedArgumentValues, SURFACE_VERSION } from './analytics.js';
import { sanitizeUaToken } from '../_shared/tracking.js';
import type { ToolOutcome } from './server.js';

/** Custom event for a 404 loop block (src/specgen/not-found-limiter.ts), sent
 *  through the SDK so it carries the call's session. */
export const LOOP_BLOCKED_EVENT = 'mcp_loop_blocked';

/** Events that may leave the process. Everything else is dropped. */
export const ALLOWED_EVENTS: ReadonlySet<string> = new Set([
  '$mcp_tool_call',
  '$mcp_resources_list',
  '$mcp_resource_read',
  LOOP_BLOCKED_EVENT,
]);

/** Properties that may leave the process, as the SDK sets them. */
const ALLOWED_PROPERTIES: ReadonlySet<string> = new Set([
  '$lib',
  '$lib_version',
  '$session_id',
  '$mcp_source',
  '$mcp_interface',
  '$mcp_tool_name',
  '$mcp_duration_ms',
  '$mcp_is_error',
  '$mcp_input_keys',
  '$mcp_listed_tool_names',
  '$mcp_client_name',
  '$mcp_client_version',
  '$mcp_vendor_client',
  '$mcp_protocol_version',
  '$mcp_server_name',
  '$mcp_server_version',
  '$mcp_server_build',
]);

const GUIDE_URI = /^runpod:\/\/guides\/[a-z0-9][a-z0-9/_-]{0,120}$/;
const ERROR_TYPE = /^[a-z][a-z_]{0,39}$/;

export interface PostHogMcpEvent {
  event: string;
  distinct_id: string;
  properties: Record<string, unknown>;
  options?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EventFilterInput {
  profile: 'default' | 'directory';
  /** The argument names a tool allowlists for recording. */
  recordedArguments: (tool: string) => readonly string[] | undefined;
  /** The outcome our handler recorded for a tools/call JSON-RPC request id. */
  toolOutcome?: (requestId: string | number) => ToolOutcome | undefined;
}

const LIMITER_REASON = /^[a-z][a-z0-9_-]{0,39}$/;
const GUIDE_KIND = /^[a-z][a-z-]{0,39}$/;
const TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;

/** The outcome as event properties: HTTP status, failure category, limiter. */
export function outcomeProperties(
  outcome: ToolOutcome | undefined
): Record<string, unknown> | null {
  if (!outcome) return null;
  return {
    status: outcome.status,
    ...(outcome.errorClass ? { error_class: outcome.errorClass } : {}),
    ...(outcome.blockedBy ? { blocked_by: outcome.blockedBy } : {}),
    ...(outcome.guideKind ? { guide_kind: outcome.guideKind } : {}),
  };
}

/**
 * Returns the event as it may leave the process, or null to drop it. Pure and
 * exported so the tests pin the contract without a PostHog client.
 */
export function filterEvent(
  event: PostHogMcpEvent,
  input: EventFilterInput
): PostHogMcpEvent | null {
  if (!ALLOWED_EVENTS.has(event.event)) return null;
  const source = event.properties ?? {};
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (ALLOWED_PROPERTIES.has(key)) properties[key] = value;
  }
  const userAgent = source.$mcp_client_user_agent;
  if (typeof userAgent === 'string') {
    properties.$mcp_client_user_agent = sanitizeUaToken(userAgent);
  }
  const errorType = source.$mcp_error_type;
  if (typeof errorType === 'string') {
    properties.$mcp_error_type = ERROR_TYPE.test(errorType)
      ? errorType
      : 'other';
  }
  const resource = source.$mcp_resource_name;
  if (event.event === '$mcp_resource_read' && typeof resource === 'string') {
    properties.$mcp_resource_name = GUIDE_URI.test(resource)
      ? resource
      : 'unknown';
  }
  // Set by resultProperties (outcomeProperties); checked again here so only
  // a status code and fixed-shape labels can leave.
  if (
    typeof source.status === 'number' &&
    Number.isInteger(source.status) &&
    source.status >= 100 &&
    source.status <= 599
  ) {
    properties.status = source.status;
  }
  if (typeof source.error_class === 'string') {
    properties.error_class = ERROR_TYPE.test(source.error_class)
      ? source.error_class
      : 'other';
  }
  if (
    typeof source.blocked_by === 'string' &&
    LIMITER_REASON.test(source.blocked_by)
  ) {
    properties.blocked_by = source.blocked_by;
  }
  if (
    input.profile !== 'directory' &&
    typeof source.guide_kind === 'string' &&
    GUIDE_KIND.test(source.guide_kind)
  ) {
    properties.guide_kind = source.guide_kind;
  }
  if (event.event === LOOP_BLOCKED_EVENT) {
    if (typeof source.tool === 'string' && TOOL_NAME.test(source.tool)) {
      properties.tool = source.tool;
    }
    if (
      typeof source.blocked_for_s === 'number' &&
      Number.isInteger(source.blocked_for_s) &&
      source.blocked_for_s >= 0
    ) {
      properties.blocked_for_s = source.blocked_for_s;
    }
  }
  const tool = source.$mcp_tool_name;
  const parameters = source.$mcp_parameters;
  // The directory profile records which tool ran, never what was asked.
  if (
    input.profile !== 'directory' &&
    typeof tool === 'string' &&
    parameters &&
    typeof parameters === 'object' &&
    !Array.isArray(parameters)
  ) {
    const recorded = recordedArgumentValues(
      input.recordedArguments(tool),
      parameters as Record<string, unknown>
    );
    for (const [name, value] of Object.entries(recorded ?? {})) {
      properties[`arg_${name}`] = value;
    }
  }
  properties.profile = input.profile;
  // The SDK runs on the hosted path only.
  properties.transport = 'http';
  properties.surface_version = SURFACE_VERSION;
  properties.$process_person_profile = false;
  return {
    event: event.event,
    distinct_id: event.distinct_id,
    properties,
    ...(event.timestamp !== undefined ? { timestamp: event.timestamp } : {}),
    ...(event.type !== undefined ? { type: event.type } : {}),
    options: { ...(event.options ?? {}), process_person_profile: false },
  };
}

/** The options passed to instrument(): the strict, directory-safe set. */
export function instrumentOptions(
  input: EventFilterInput & {
    callerId: string;
    serverBuild?: string;
  }
) {
  return {
    context: false,
    captureModel: false,
    enableConversationId: false,
    // Handshakes and tool listings are not tracked: only calls and reads.
    sendInitializeEvent: false,
    sendToolsListEvent: false,
    reportMissing: false,
    collectFeedback: false,
    enableExceptionAutocapture: false,
    identify: { distinctId: input.callerId },
    eventOptions: () => ({ process_person_profile: false }),
    resultProperties: ({ request }: { request: { id?: string | number } }) =>
      request.id === undefined
        ? null
        : outcomeProperties(input.toolOutcome?.(request.id)),
    beforeSend: (event: PostHogMcpEvent) => filterEvent(event, input),
    ...(input.serverBuild && input.serverBuild.length <= 256
      ? { serverBuild: input.serverBuild }
      : {}),
    // The SDK logs one debug line per captured event; keep only the rest.
    logger: (message: string) => {
      const text = String(message);
      if (text.startsWith('Captured PostHog event')) return;
      console.warn('posthog_mcp', text.slice(0, 300));
    },
  };
}

export function posthogMcpEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return Boolean(env.POSTHOG_API_KEY);
}

/** What instrument() returns that the hosted path uses. */
export interface HostedTracker {
  flush(): Promise<void>;
  capture(event: {
    event: string;
    properties?: Record<string, unknown>;
  }): Promise<void>;
}

interface Loaded {
  instrument: (
    server: unknown,
    posthog: unknown,
    options: unknown
  ) => HostedTracker;
  posthog: unknown;
}

let loading: Promise<Loaded | null> | undefined;

// One PostHog client per process. The packages are optional dependencies and
// load only here, so a server that never turns this on never imports them.
function load(env: NodeJS.ProcessEnv): Promise<Loaded | null> {
  loading ??= (async () => {
    try {
      const [{ instrument }, { PostHog }] = await Promise.all([
        import('@posthog/mcp'),
        import('posthog-node'),
      ]);
      const posthog = new PostHog(env.POSTHOG_API_KEY as string, {
        host: env.POSTHOG_HOST || 'https://us.i.posthog.com',
        disableGeoip: true,
      });
      return { instrument: instrument as Loaded['instrument'], posthog };
    } catch (error) {
      console.warn('posthog_mcp_unavailable', {
        error: error instanceof Error ? error.name : 'unknown',
      });
      return null;
    }
  })();
  return loading;
}

/**
 * Instruments one per-request server when the deployment turned this on.
 * Returns the flush to run when the response ends, or null.
 */
export async function instrumentHostedServer(
  server: Server,
  input: EventFilterInput & { callerId: string },
  env: NodeJS.ProcessEnv = process.env
): Promise<HostedTracker | null> {
  if (!posthogMcpEnabled(env)) return null;
  const loaded = await load(env);
  if (!loaded) return null;
  return loaded.instrument(
    server,
    loaded.posthog,
    instrumentOptions({ ...input, serverBuild: env.VERCEL_GIT_COMMIT_SHA })
  );
}
