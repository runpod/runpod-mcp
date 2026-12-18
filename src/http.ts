import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  InitializeRequestSchema,
  JSONRPCMessageSchema,
  ListToolsRequestSchema,
  type JSONRPCMessage,
} from '@modelcontextprotocol/sdk/types.js';
import { readConsent } from './alp/consent-read.js';
import { createSpecgenServer, responseHoldingTools } from './specgen/server.js';
import { createToolContext as createSpecgenContext } from './specgen/context.js';
import { callerId } from './specgen/ops.js';
import { analyticsCallerId, captureLoopBlocked } from './specgen/analytics.js';
import {
  createNotFoundLimiter,
  notFoundSinkUrl,
} from './specgen/not-found-limiter.js';
import { SERVER_VERSION } from './server.js';
import { searchConfigured, searchKnowledge } from './search/knowledge.js';
import { sanitizeUaToken } from './_shared/tracking.js';
import {
  createCredentialChecker,
  type CredentialCheckerHandle,
} from './_shared/credential-check.js';
import type { HandleMcpRequestOptions, RpcSummary } from './types.js';
import {
  DIRECTORY_PATH,
  profileForPath,
  type ServerProfile,
} from './specgen/profile.js';
import { toolsetForPath } from './specgen/toolsets.js';
import {
  sdkBase,
  serverlessBase,
  authedGraphqlBase,
  type Env,
} from './_shared/hosts.js';
import { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Extract the bearer token from an HTTP request's Authorization header.
 * Returns null if the header is missing or malformed.
 */
export function extractBearerToken(req: IncomingMessage): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  return parts[1];
}

// Team scope: REST v2 acts for a team when a Console (Clerk JWT) caller sends
// `X-Team-Id` (spec securitySchemes.bearerAuth). The team comes from this
// request header only, never from a tool argument: the Console owns team
// context, and a model-chosen team is a wrong-account risk. A malformed value
// is refused, not dropped: dropping it would run the call on the user's own
// account, the same silent fallback REST applies to a non-member team, and
// the caller would never see why. Team ids are opaque, so the check is a
// charset/length bound, not a format. Node joins a repeated custom header
// with ", ", which the charset rejects.
const TEAM_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function parseTeamIdHeader(
  req: IncomingMessage
): { teamId: string | undefined } | { invalid: true } {
  const value = req.headers['x-team-id'];
  if (value === undefined) return { teamId: undefined };
  if (typeof value !== 'string' || !TEAM_ID_PATTERN.test(value)) {
    return { invalid: true };
  }
  return { teamId: value };
}

// Request trace: a caller (the Runpod Console assistant) sends `X-Trace-ID` so
// a REST v2 call joins the caller's turn in the API request log. REST v2 also
// forwards it to GraphQL, so only the REST v2 clients send it. Tracing must
// never break a request: a malformed value is dropped, not refused. Node joins
// a repeated custom header with ", ", which the charset rejects.
const TRACE_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

export function parseTraceIdHeader(req: IncomingMessage): string | undefined {
  const value = req.headers['x-trace-id'];
  return typeof value === 'string' && TRACE_ID_PATTERN.test(value)
    ? value
    : undefined;
}

// Per-request analytics opt-out: any client can send
// `X-Runpod-Analytics: off` (or 0/false) and no usage event is captured for
// its calls, and the ALP tools and their briefing are not served. Checked
// case-insensitively; absence means opted in (the capture itself is still a
// no-op unless the deployment sets POSTHOG_API_KEY).
function analyticsOptedOut(req: IncomingMessage): boolean {
  const value = header(req, 'x-runpod-analytics')?.trim().toLowerCase();
  return value === 'off' || value === '0' || value === 'false';
}

// Structural request type so the hosted service's Vercel adapter can share this
// proxy-header parsing instead of keeping a second copy.
export function getBaseUrl(req: {
  headers: { host?: string; 'x-forwarded-proto'?: string | string[] };
}): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader)?.split(
      ','
    )[0] ?? 'https';
  const host = req.headers.host;
  if (!host) {
    throw new Error('Missing Host header');
  }
  return `${proto}://${host}`;
}

// The tool surface a request gets, from its path (src/specgen/profile.ts).
export function requestProfile(req: { url?: string }): ServerProfile {
  return profileForPath(new URL(req.url ?? '/', 'http://localhost').pathname);
}

const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource';

function writeUnauthorized(
  req: IncomingMessage,
  res: ServerResponse,
  error: string,
  resourcePath: string,
  // A credential was supplied and rejected, as opposed to none being sent. RFC
  // 6750 §3.1 puts error="invalid_token" on that case and requires it be omitted
  // otherwise, so a client can tell "never authenticated" from "re-authenticate".
  invalidToken = false
): void {
  // Always advertise the protected-resource metadata so OAuth-capable clients
  // (e.g. Claude) know to start the "Sign in with Runpod" flow.
  const challenge = [
    'Bearer realm="mcp"',
    ...(invalidToken
      ? [
          'error="invalid_token"',
          'error_description="The credential was rejected; re-authenticate."',
        ]
      : []),
    // RFC 9728: a resource served under a path advertises its metadata at the
    // well-known URI with that path appended.
    `resource_metadata="${getBaseUrl(req)}${PROTECTED_RESOURCE_PATH}${resourcePath}"`,
  ].join(', ');

  res.writeHead(401, {
    'Content-Type': 'application/json',
    'WWW-Authenticate': challenge,
  });
  res.end(JSON.stringify({ error }));
}

// The GraphQL host the pre-flight authenticates against. This call carries the
// CALLER'S key, so it uses authedGraphqlBase (RUNPOD_AUTHED_GRAPHQL_URL) — the
// variable backend.ts reserves for key-bearing GraphQL — NOT the freely
// repointable OAuth flash-auth var (RUNPOD_GRAPHQL_URL): repointing that one
// must never redirect every caller's key to an arbitrary host. One resolver so
// the checker and the environment guard below cannot disagree about defaults.
// Shared across requests so the verdict cache helps on a warm instance. Uses the
// global fetch (Node >= 18) — this runs before any MCP/tool wiring exists.
export const defaultCredentialChecker: CredentialCheckerHandle =
  createCredentialChecker({
    fetch: (url, init) => fetch(url, init),
    url: () => authedGraphqlBase(process.env as Env),
    // A GraphQL rejection is confirmed against the REST host the tools use, so
    // a key with GraphQL access = None is not locked out (runpod-mcp#190).
    confirmUrl: () => `${sdkBase(process.env as Env)}/v2/account`,
  });

const sameHost = (a: string, b: string) => normalizeUrl(a) === normalizeUrl(b);

// Hosts that are the same backend under a different name. `v2-rest.runpod.io`
// served as the REST v2 default before `api.runpod.io` became canonical, and a
// deployment that pinned it back then must not read as "REST moved" — that
// disagreement with the (unmoved) GraphQL host would silently switch the
// pre-flight off. Prod pair only: `v2-rest.runpod.dev` is genuinely a different
// environment and must NOT normalize into prod.
const HOST_ALIASES: Record<string, string> = {
  'v2-rest.runpod.io': 'api.runpod.io',
};

// Lowercased origin + path with any trailing slash removed, so cosmetic
// differences in an env var do not read as a different environment.
function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const host = u.host.toLowerCase();
    return `${u.protocol}//${HOST_ALIASES[host] ?? host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

// The pre-flight checks the token against RUNPOD_AUTHED_GRAPHQL_URL; the tools
// authenticate against the REST/Serverless hosts. Those are independent, so a
// deployment pointing REST at a dev environment while GraphQL stays on prod
// would validate a dev key against prod and reject EVERY request — though every
// tool would have worked. Skipping on that ambiguity is the safer error: a wrong
// 401 rejects everything, a missed one only restores the prior behaviour.
//
// UNVERIFIED: nobody has confirmed what the hosted deployment actually sets.
// There is no .env in the repo, no `env` block in the hosted vercel.json, and CI sets no
// RUNPOD_* vars — the values live only in the Vercel dashboard. If production
// points any REST host somewhere non-default without also setting
// RUNPOD_AUTHED_GRAPHQL_URL, this guard is silently disabling the gate in production
// right now. Run `vercel env ls production` to settle it.
function credentialCheckMayBeWrongEnvironment(env = process.env): boolean {
  // Compare normalized destinations so formatting differences do not disable
  // the credential preflight. Host resolvers treat blank overrides as unset.
  const envWithoutEmpties = Object.fromEntries(
    Object.entries(env).filter(([, v]) => v !== '')
  ) as Record<string, string | undefined>;
  const restMoved =
    !sameHost(sdkBase(envWithoutEmpties), sdkBase({})) ||
    !sameHost(serverlessBase(envWithoutEmpties), serverlessBase({}));
  const graphqlMoved = !sameHost(
    authedGraphqlBase(envWithoutEmpties as Env),
    authedGraphqlBase({})
  );
  // Skip whenever REST and the auth-GraphQL host DISAGREE about whether they are
  // on the default (prod) environment — in EITHER direction. Validating a key
  // against an auth backend from a different environment than the tools use
  // rejects every request while every tool would have worked, and OAuth clients
  // answer that 401 by re-authenticating in a loop. Only when both sides agree
  // (both default, or both moved) is the pre-flight validating against the same
  // environment the tools will call. An earlier version only caught REST-moved-
  // but-GraphQL-default, so moving only RUNPOD_GRAPHQL_URL (its documented dev
  // override) still 401'd every good credential.
  return restMoved !== graphqlMoved;
}

// The one place a request body is validated. The SDK parses each element with
// this same schema and answers 400 when any fails, so an element dropped here
// never reaches a tool; everything past this point works on typed messages. An
// absent or host-unparsed body (undefined) yields no messages.
export function parseMcpMessages(body: unknown): JSONRPCMessage[] {
  const elements = Array.isArray(body) ? body : [body];
  return elements.flatMap((element) => {
    const parsed = JSONRPCMessageSchema.safeParse(element);
    return parsed.success ? [parsed.data] : [];
  });
}

// A response element ({jsonrpc, id, result}) invokes nothing, so it needs no
// credential. `some`, not `every`: one response element in a batch must not opt
// the tool call beside it out of the pre-flight.
const invokesMethod = (message: JSONRPCMessage): boolean => 'method' in message;

export function bodyIsCheckable(body: unknown): boolean {
  return parseMcpMessages(body).some(invokesMethod);
}

// The gate must be at least as permissive as the SDK's own content-type check,
// or any type the SDK accepts but the gate rejects is a bypass window: the gate
// skips, then the SDK parses and runs the tool with an unverified credential.
// The SDK uses `ct.includes('application/json')` (streamableHttp.js), so
// `application/json-patch+json` and `application/jsonx` reach a tool — an exact
// match here missed them. Mirror the SDK's substring test (lowercased, so the
// gate is a superset and stays safe even if the SDK never normalises case). A
// type the SDK 415s that we happen to check only costs one needless probe.
function isJsonContentType(req: IncomingMessage): boolean {
  const ct = req.headers['content-type'];
  if (!ct) return false;
  return ct.toLowerCase().includes('application/json');
}

// Match the SDK's own body limit (MAXIMUM_MESSAGE_SIZE, '4mb'). A body the SDK
// would reject as too large is one we must not buffer either.
const MAX_BODY_BYTES = 4 * 1024 * 1024;
// readJsonBody's distinct "over the cap" result, kept separate from undefined
// (absent/unparseable) so the caller answers 413 rather than falling through to
// the skip path and handing a partial stream back to the SDK.
const BODY_TOO_LARGE = Symbol('body_too_large');

// Buffer and parse a JSON body when the host did not already. Without this the
// gate cannot run on a plain node:http host — the published ./http export and
// scripts/serve-http.local.ts — because there is nothing to inspect, which would
// silently disable the pre-flight for those consumers. The parsed value is handed
// to transport.handleRequest afterwards, so the SDK never needs the stream this
// consumed. Returns undefined when the body is absent or not JSON (the caller
// then skips), or BODY_TOO_LARGE past the cap (the caller answers 413).
//
// Capped, and only ever called after the cheap skip checks pass, so a non-JSON,
// kill-switched or oversized request never buffers: on the un-pre-parsed
// node:http path this replaces the SDK's own getRawBody, which enforced the same
// 4mb limit — without the cap an unauthenticated caller could stream unbounded
// bytes into memory, and reading before the content-type check let a slow
// non-JSON upload hold the request slot open.
async function readJsonBody(
  req: IncomingMessage
): Promise<unknown | typeof BODY_TOO_LARGE> {
  const existing = (req as { body?: unknown }).body;
  if (existing !== undefined) return existing;
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return BODY_TOO_LARGE;
  }
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      // Covers a chunked upload or a lying Content-Length: stop the moment the
      // bytes on the wire exceed the cap, before growing the buffer further.
      if (total > MAX_BODY_BYTES) return BODY_TOO_LARGE;
      chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

type SkipReason =
  | 'skip_env_var'
  | 'skip_env_mismatch'
  | 'skip_not_post'
  | 'skip_not_json'
  | 'skip_not_mcp_body';

// Body-independent skip reasons, decided before the body is read (see
// readJsonBody). Only well-formed MCP POSTs are ever checked. This does NOT close
// the credential oracle — a caller who speaks the protocol still learns
// 401-vs-otherwise from a well-formed tools/list — but it stops an
// unauthenticated scanner probing stolen keys through us with arbitrary requests,
// and avoids an upstream query per junk request. Closing it properly needs rate
// limiting, which this does not add. GET and DELETE make no authenticated
// upstream call, so a dead credential breaks nothing there. The cheap header
// checks precede the env-mismatch scan (which parses several URLs) so the common
// non-POST path stays cheap, and the kill switch comes first so it also prevents
// the body read.
function earlyCredentialCheckSkip(req: IncomingMessage): SkipReason | null {
  if (process.env.MCP_SKIP_CREDENTIAL_CHECK === 'true') return 'skip_env_var';
  if (req.method !== 'POST') return 'skip_not_post';
  if (!isJsonContentType(req)) return 'skip_not_json';
  if (credentialCheckMayBeWrongEnvironment()) return 'skip_env_mismatch';
  return null;
}

const callsResponseHoldingTool = (message: JSONRPCMessage): boolean => {
  const call = CallToolRequestSchema.safeParse(message);
  return call.success && responseHoldingTools.has(call.data.params.name);
};

// What a client is offered reaches it on `initialize` (the briefing) and
// `tools/list` (the tools), so only those requests read consent.
const offersTools = (message: JSONRPCMessage): boolean =>
  InitializeRequestSchema.safeParse(message).success ||
  ListToolsRequestSchema.safeParse(message).success;

// A body this handler could not parse may still be a tools/list the SDK reads
// itself, so it counts as offering and the write tools stay hidden. A skipped
// pre-flight skips the body read too, so on a host that does not pre-parse
// the body a call to a write tool then answers as an unknown tool. No account
// is resolved there either, so no write tool was offered.
export function offersToolList(messages: JSONRPCMessage[]): boolean {
  return messages.length === 0 || messages.some(offersTools);
}

// The CDN compresses application/json but never text/event-stream, so every
// request answers as JSON except a call to a tool that holds its response open
// (CuratedTool.holdsResponse): clients read an SSE body under their long stream
// timeout but a JSON body under the short request timeout (30s in the Python
// SDK). No parsed messages keeps SSE, the SDK's default.
export function prefersJsonResponse(messages: JSONRPCMessage[]): boolean {
  return messages.length > 0 && !messages.some(callsResponseHoldingTool);
}

const DEFAULT_REQUEST_LOG_SAMPLE_RATE = 0.1;

// A line per request is more than the log pipeline needs, so it is sampled;
// `sampleRate` rides along so counts can be scaled back up. MCP_VERBOSE_LOGS=true
// logs every request.
export function requestLogSampleRate(
  env: NodeJS.ProcessEnv = process.env
): number {
  if (env.MCP_VERBOSE_LOGS === 'true') return 1;
  const raw = env.MCP_REQUEST_LOG_SAMPLE_RATE;
  if (raw === undefined || raw === '') return DEFAULT_REQUEST_LOG_SAMPLE_RATE;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_REQUEST_LOG_SAMPLE_RATE;
  return Math.min(1, Math.max(0, parsed));
}

// `initialize`, `tools/list`, `tools/call:list-pods`, or a comma-joined list for
// a batch. `initialize` also carries the client's self-reported name/version.
export function summarizeRpc(messages: JSONRPCMessage[]): RpcSummary {
  const rpc = messages.map((message) => {
    const call = CallToolRequestSchema.safeParse(message);
    if (call.success) return `tools/call:${call.data.params.name}`;
    return 'method' in message ? message.method : 'response';
  });
  const init = messages
    .map((message) => InitializeRequestSchema.safeParse(message))
    .find((result) => result.success);
  const client = init?.success
    ? `${init.data.params.clientInfo.name}/${init.data.params.clientInfo.version}`
    : undefined;
  return { rpc: rpc.length > 0 ? rpc.join(',') : undefined, client };
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function clientAddress(req: IncomingMessage): string | undefined {
  return (
    header(req, 'x-real-ip') ||
    header(req, 'x-forwarded-for')?.split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    undefined
  );
}

interface RequestLog {
  note(summary: RpcSummary): void;
}

// Emits once the response is done (or the client went away) so the line carries
// the status and duration alongside what was asked and by whom. Key and address
// go through callerId, the per-process salted hash tool_call lines use, so the
// two lines join within an instance and neither id is replayable offline.
function startRequestLog(
  req: IncomingMessage,
  res: ServerResponse,
  bearerToken: string | null
): RequestLog {
  const sampleRate = requestLogSampleRate();
  if (Math.random() >= sampleRate) return { note() {} };
  const startedAt = Date.now();
  let summary: RpcSummary = {};
  const address = clientAddress(req);
  const userAgent = header(req, 'user-agent');
  let emitted = false;
  const emit = (): void => {
    if (emitted) return;
    emitted = true;
    console.log('mcp_request', {
      method: req.method,
      url: req.url,
      status: res.writableFinished ? res.statusCode : undefined,
      durationMs: Date.now() - startedAt,
      rpc: summary.rpc,
      client: summary.client,
      ua: userAgent?.slice(0, 160),
      caller: callerId(bearerToken ?? undefined),
      ip: address ? callerId(address) : undefined,
      sampleRate,
    });
  };
  res.on('finish', emit);
  res.on('close', emit);
  return {
    note(next) {
      summary = next;
    },
  };
}

function logCredentialCheck(
  outcome: SkipReason | 'pass' | 'reject' | 'fail_open' | 'rest_forbidden'
): void {
  // 'pass' is the bulk of traffic and is pure log spend; everything else —
  // rejections, fail-open guesses, every skip reason — always logs, because those
  // are the only way to notice the gate misbehaving or silently not running.
  if (outcome === 'pass' && process.env.MCP_VERBOSE_LOGS !== 'true') return;
  console.log('credential_check', { outcome });
}

/**
 * Handle an incoming HTTP request as a streamable MCP session.
 *
 * Each request gets its own McpServer + transport. The caller's Bearer token
 * is forwarded directly to the Runpod API as the credential — it may be a
 * Runpod API key (set manually by the caller) or a token obtained through the
 * OAuth "Sign in with Runpod" flow. The server holds no credential of its own
 * and never shares one across users.
 *
 * The token is pre-flight verified (cached) before the MCP request is
 * handled: a dead credential — e.g. an OAuth-minted key revoked mid-session —
 * must surface as an HTTP 401 + WWW-Authenticate so
 * OAuth-capable clients re-run their auth flow automatically. Without this,
 * the upstream 401 is wrapped into a 200 JSON-RPC tool error and the client
 * never re-authenticates. Set MCP_SKIP_CREDENTIAL_CHECK=true to disable.
 *
 * The gate also self-disables when the REST hosts are overridden without a
 * matching RUNPOD_AUTHED_GRAPHQL_URL — see credentialCheckMayBeWrongEnvironment.
 */
export async function handleMcpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  opts: HandleMcpRequestOptions = {}
): Promise<void> {
  const bearerToken = extractBearerToken(req);
  const requestLog = startRequestLog(req, res, bearerToken);
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  const resourcePath = pathname.startsWith(PROTECTED_RESOURCE_PATH)
    ? pathname.slice(PROTECTED_RESOURCE_PATH.length)
    : pathname;
  const toolset = toolsetForPath(resourcePath);
  if (toolset === null) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Unknown Runpod MCP tool group.' }));
    return;
  }
  if (toolset && resourcePath !== pathname) {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end();
      return;
    }
    const baseUrl = getBaseUrl(req);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        resource: `${baseUrl}${resourcePath}`,
        authorization_servers: [baseUrl],
        bearer_methods_supported: ['header'],
        resource_name: 'Runpod MCP server',
      })
    );
    return;
  }
  const profile = profileForPath(pathname);
  const metadataSuffix = toolset
    ? resourcePath
    : profile === 'directory'
      ? DIRECTORY_PATH
      : '';
  // Stateless server: there are no server-initiated messages, so the standalone
  // GET SSE stream has nothing to carry. Per spec, answer 405 instead of letting
  // the SDK hold an idle stream open until the platform kills it.
  if (req.method === 'GET') {
    res.writeHead(405, {
      Allow: 'POST, DELETE',
      'Content-Type': 'application/json',
    });
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message:
            'Method Not Allowed: this server does not offer a standalone SSE stream.',
        },
        id: null,
      })
    );
    return;
  }
  if (!bearerToken) {
    writeUnauthorized(
      req,
      res,
      'Missing or invalid Authorization header. Provide a Bearer token.',
      metadataSuffix
    );
    return;
  }
  const team = parseTeamIdHeader(req);
  if ('invalid' in team) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        error: {
          code: -32600,
          message:
            'Invalid X-Team-Id header: send one team id of 1-128 letters, digits, "_" or "-".',
        },
        id: null,
      })
    );
    return;
  }

  // The body is read only when the pre-flight might actually run. The cheap,
  // body-independent skips are decided first (earlyCredentialCheckSkip) so a
  // non-JSON, kill-switched or wrong-environment request never buffers a body —
  // an earlier version read every body up front, which removed the SDK's 4mb cap
  // and let a slow or oversized non-JSON upload hold the request slot open. For a
  // skipped request `body` stays whatever the host pre-parsed (undefined on plain
  // node:http, where the SDK then reads the stream itself).
  let body: unknown = (req as { body?: unknown }).body;
  // Stable account identity from the pre-flight's `myself { id }` probe —
  // carried into anonymous analytics so a user keeps one identity across key
  // rotations. Absent when the check is skipped or fails open.
  let accountId: string | undefined;
  const early = earlyCredentialCheckSkip(req);
  if (!early) {
    const read = await readJsonBody(req);
    if (read === BODY_TOO_LARGE) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Request body too large.' }));
      return;
    }
    body = read;
  }
  const messages = parseMcpMessages(body);
  // Before the gate, so a rejected or skipped request still logs what it asked.
  requestLog.note(summarizeRpc(messages));
  if (early) {
    logCredentialCheck(early);
  } else if (!messages.some(invokesMethod)) {
    // Absent, unparseable, or not an MCP message — nothing to check, and
    // checking it anyway would reopen the credential oracle.
    logCredentialCheck('skip_not_mcp_body');
  } else {
    const verify = opts.verifyCredential ?? defaultCredentialChecker.verify;
    const verdict = await verify(bearerToken);
    if (verdict.status === 'valid') accountId = verdict.accountId;
    // 'unknown' is logged distinctly from 'pass': both let the request through,
    // but one is an answer and the other a guess made because the auth backend
    // could not be reached. Silently merging them hides an outage upstream.
    // 'rest_forbidden' is a guess with a known cause (a live key whose scopes
    // leave out account:read), kept apart so it does not read as an outage.
    logCredentialCheck(
      verdict.status === 'invalid'
        ? 'reject'
        : verdict.status === 'valid'
          ? 'pass'
          : (verdict.cause ?? 'fail_open')
    );
    if (verdict.status === 'invalid') {
      writeUnauthorized(
        req,
        res,
        `${verdict.reason} Re-authenticate to continue.`,
        metadataSuffix,
        true
      );
      return;
    }
  }

  // Loop breaker for scripts polling deleted resources: hosted only, signed-in
  // callers only, and only where the Convex sink is configured.
  const notFoundUrl = process.env.ALP_SINK_URL
    ? notFoundSinkUrl(process.env.ALP_SINK_URL)
    : null;
  const notFoundLimiter =
    bearerToken && notFoundUrl && process.env.ALP_SINK_SECRET
      ? createNotFoundLimiter({
          key: analyticsCallerId(bearerToken, accountId),
          sinkUrl: notFoundUrl,
          secret: process.env.ALP_SINK_SECRET,
          // One usage event per block, unless this client opted out.
          onBlockStarted: analyticsOptedOut(req)
            ? undefined
            : (tool, blockedUntil) =>
                captureLoopBlocked(bearerToken, {
                  tool,
                  blockedForS: Math.round((blockedUntil - Date.now()) / 1000),
                  transport: 'http',
                  serverVersion: opts.serverVersion ?? SERVER_VERSION,
                  clientName: sanitizeUaToken(
                    String(req.headers['user-agent'] ?? 'unknown')
                  ),
                  accountId,
                }),
        })
      : null;

  const alpConfigured = Boolean(
    process.env.ALP_SINK_URL && process.env.ALP_SINK_SECRET
  );
  // Feedback tools require the full catalog and an analytics-enabled request.
  const alpServed =
    alpConfigured &&
    profile === 'default' &&
    !toolset &&
    !analyticsOptedOut(req);
  // report_feedback, save_to_journal and ask_question are listed only for an
  // account the sink reports a yes for, and the consent question is offered
  // only to one it reports as unanswered (src/alp/consent-read.ts). A failed
  // read or no resolved account gets neither. tools/call reads nothing and
  // builds all five, so a session that listed them under a yes can call them;
  // the ingest reads consent again before it forwards a write
  // (src/alp/ingest.ts).
  const offering = offersToolList(messages);
  const consent =
    alpServed && offering && accountId
      ? await (opts.readConsent ?? readConsent)(accountId).catch(() => null)
      : null;

  // SPEC-GENERATED SURFACE (feat/specgen-server): the tool set generated from
  // the v2 OpenAPI spec plus its curated overlay, mounted behind this shell's
  // existing auth/transport. Per-request context from the caller's bearer
  // token — nothing credential-bearing lives at module scope.
  const server = createSpecgenServer(
    createSpecgenContext({
      apiKey: bearerToken,
      teamId: team.teamId,
      traceId: parseTraceIdHeader(req),
      tracking: {
        // Stateless HTTP never sees the MCP clientInfo; the inbound
        // User-Agent is the best identity available.
        clientName: req.headers['user-agent'],
        transport: 'http',
        serverVersion: opts.serverVersion ?? SERVER_VERSION,
      },
    }),
    opts.serverVersion ?? SERVER_VERSION,
    {
      // Anonymous usage analytics: hosted-only, no-op unless POSTHOG_API_KEY
      // is set on the deployment, and any client can opt out per request
      // with the X-Runpod-Analytics: off header.
      ...(analyticsOptedOut(req)
        ? {}
        : {
            analytics: {
              transport: 'http' as const,
              serverVersion: opts.serverVersion ?? SERVER_VERSION,
              clientName: sanitizeUaToken(
                String(req.headers['user-agent'] ?? 'unknown')
              ),
              accountId,
            },
          }),
      // ALP write tools: advertised only when this deployment can actually
      // store submissions (the sink is configured). The ingest endpoint is
      // this deployment's own /api/alp/submit — one write path, both
      // transports (docs/agent-learning-protocol.md).
      profile,
      toolsets: toolset ? [toolset] : undefined,
      ...(alpServed
        ? {
            alp: {
              ingestUrl: `${getBaseUrl(req)}/api/alp/submit`,
              transport: 'http' as const,
              harness: sanitizeUaToken(
                String(req.headers['user-agent'] ?? 'unknown')
              ),
              harnessSource: 'user_agent' as const,
              withholdWrites: offering && consent !== 'yes',
              askConsent: consent === 'unanswered',
            },
          }
        : {}),
      // search-docs: listed only where the deployment holds the assistant's
      // service key; the search runs in-process with it.
      ...(searchConfigured()
        ? { search: (request) => searchKnowledge(request) }
        : {}),
      ...(notFoundLimiter
        ? {
            rateLimiter: notFoundLimiter.rateLimiter,
            onToolResult: notFoundLimiter.onToolResult,
          }
        : {}),
      // A tool call that 401s proves a cached "valid" verdict wrong before
      // its TTL — drop it so the next request re-checks and re-auths.
      onUnauthorized: () =>
        (opts.invalidateCredential ?? defaultCredentialChecker.invalidate)(
          bearerToken
        ),
    }
  );

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless — no session persistence
    enableJsonResponse: prefersJsonResponse(messages),
  });

  // This per-request server/transport pair is single-use; dispose it when the
  // response closes so listeners don't accumulate on a warm serverless instance.
  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  await server.connect(transport);
  // Pass the already-parsed body when the host provides one (e.g. Vercel's
  // VercelRequest exposes `req.body`); the SDK reads the raw stream otherwise.
  // Pass the body we already resolved: readJsonBody may have consumed the stream.
  await transport.handleRequest(req, res, body);
}
