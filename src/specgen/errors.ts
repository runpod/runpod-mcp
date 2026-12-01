// The machine-readable contract of a failed tool call: the error envelope sent
// in `structuredContent` beside the legacy text (which stays as it was). An
// agent branches on `code`, repeats the call only when `temporary` is true,
// and waits at least `retry_after_ms` first.
//
// Everything here is built from typed metadata the producers set on the
// ToolResult, never from the rendered payload: the payload can hold upstream
// strings and request values, and the secret redactor only understands `env`
// maps, so a second carrier copied from it would widen what leaves the server.

import type { ToolResult } from './dispatch.js';

export type ErrorCode =
  | 'invalid_arguments'
  | 'invalid_cursor'
  | 'unknown_tool'
  | 'not_found'
  | 'unauthenticated'
  | 'forbidden'
  | 'insufficient_balance'
  | 'conflict'
  | 'request_rejected'
  | 'rate_limited'
  | 'lookup_loop_blocked'
  | 'upstream_error'
  | 'outcome_unknown';

/** Whether a failed call can have had an effect, when its producer knows the
 *  phase: `none` = failed before any effectful step; `possible` = an
 *  effectful step may have run or output was consumed. Unset = no evidence. */
export type Effect = 'none' | 'possible';

export interface FieldProblem {
  /** Dotted path made only of schema-declared names, array indices, `*` for a
   *  caller-chosen key, or (top level only) the caller's own unknown argument
   *  name, truncated. Never a value. */
  path: string;
  keyword: string;
  /** Schema enum/const values only. */
  allowed?: unknown[];
}

export interface ErrorDetails {
  fields?: FieldProblem[];
  /** Served tool names only. */
  suggestions?: string[];
  partial_output?: true;
}

/** Internal failure metadata on a ToolResult or HttpError. Never sent as-is. */
export interface FailureMeta {
  errorCode?: ErrorCode;
  effect?: Effect;
  /** Minimum backoff from a 429's headers or the local limiter. */
  retryAfterMs?: number;
  /** A Runpod API answered with this non-OK status (not a synthetic one). */
  upstream?: boolean;
  /** Repeating the same call cannot succeed (a server-authored GraphQL
   *  document rejected, a TLS certificate failure). */
  permanent?: boolean;
  details?: ErrorDetails;
}

export interface ErrorEnvelope {
  code: ErrorCode;
  message: string;
  temporary: boolean;
  retry_after_ms?: number;
  upstream_status?: number;
  details?: ErrorDetails;
  recovery?: string;
}

export const MAX_FIELDS = 20;
export const MAX_ALLOWED = 20;
export const MAX_UNKNOWN_ARGS = 10;
export const MAX_NAME_CHARS = 64;
export const MAX_SUGGESTIONS = 5;

/** A caller-chosen top-level argument name, bounded for the envelope. */
export const boundedName = (name: string): string =>
  name.length > MAX_NAME_CHARS ? `${name.slice(0, MAX_NAME_CHARS)}…` : name;

/** Field problems for the envelope, bounded. */
export function boundedFields(fields: FieldProblem[]): FieldProblem[] {
  return fields.slice(0, MAX_FIELDS).map(({ path, keyword, allowed }) => ({
    path,
    keyword,
    ...(allowed ? { allowed: allowed.slice(0, MAX_ALLOWED) } : {}),
  }));
}

/**
 * A server failure that may have landed: a non-idempotent call answered by a
 * 5xx, a 408, a deadline or a dropped connection, unless the request is known
 * never to have left or its producer knows it failed before any effect. The
 * legacy recovery hint and the envelope's `outcome_unknown` both use this, so
 * the two cannot disagree.
 */
export function ambiguousWrite(result: ToolResult, idempotent: boolean) {
  return (
    !idempotent &&
    result.effect !== 'none' &&
    (result.status >= 500 || result.status === 408) &&
    result.requestDelivery !== 'not_sent'
  );
}

function hasFieldErrors(payload: unknown): boolean {
  const errors = (payload as { errors?: unknown } | null)?.errors;
  return Array.isArray(errors) && errors.length > 0;
}

function codeFromStatus(result: ToolResult): ErrorCode {
  const { status } = result;
  if (status === 400 || status === 422) {
    // A local 400 is always about the call's arguments. Upstream answers
    // business-rule failures (no capacity, no balance) with 400 too, so only
    // one carrying REST field errors is an argument problem.
    if (!result.upstream) return 'invalid_arguments';
    return hasFieldErrors(result.payload)
      ? 'invalid_arguments'
      : 'request_rejected';
  }
  if (status === 401) return 'unauthenticated';
  if (status === 402) return 'insufficient_balance';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status === 408 || status >= 500) return 'upstream_error';
  if (status >= 400) return 'request_rejected';
  return 'upstream_error';
}

function isTemporary(
  code: ErrorCode,
  result: ToolResult,
  idempotent: boolean
): boolean {
  if (result.permanent || result.effect === 'possible') return false;
  const replayable =
    idempotent ||
    result.effect === 'none' ||
    result.requestDelivery === 'not_sent';
  if (code === 'rate_limited') return replayable;
  if (code === 'upstream_error') return replayable;
  return false;
}

const MESSAGES: Record<ErrorCode, string> = {
  invalid_arguments: 'The arguments do not match what this tool accepts.',
  invalid_cursor: 'The cursor does not belong to this list call.',
  unknown_tool: 'This server has no tool by that name.',
  not_found: 'The requested resource was not found.',
  unauthenticated: 'The Runpod API key is missing or invalid.',
  forbidden: 'This API key is not permitted to perform this operation.',
  insufficient_balance: 'The account balance is too low for this operation.',
  conflict: 'The request conflicts with the current state of the resource.',
  request_rejected: 'Runpod rejected this request.',
  rate_limited: 'Rate limited by the Runpod API.',
  lookup_loop_blocked:
    'This lookup has failed repeatedly with not-found and is paused.',
  upstream_error: 'The Runpod API failed to complete the request.',
  outcome_unknown:
    'The request failed in a way that leaves its outcome unknown; it may have taken effect.',
};

const JOB_SUBMISSION_TOOLS = new Set([
  'run-endpoint',
  'runsync-endpoint',
  'retry-job',
]);

// One short, static next step for the codes whose next step a client that
// forwards only structuredContent could not otherwise work out.
function recoveryFor(
  code: ErrorCode,
  toolName: string,
  result: ToolResult
): string | undefined {
  if (toolName === 'stream-job' && result.details?.partial_output)
    return 'Output already returned by earlier polls was consumed and cannot be fetched again. Another stream-job call resumes from where this one stopped; get-job-status reads the status without streaming.';
  if (code === 'invalid_cursor')
    return 'Pass pagination.nextCursor unchanged with the same arguments, or omit cursor to restart from the first page.';
  if (code === 'unknown_tool')
    return 'Call a tool by a name this server lists; details.suggestions holds close matches when there are any.';
  if (code === 'outcome_unknown')
    return JOB_SUBMISSION_TOOLS.has(toolName)
      ? 'Do not resubmit yet: check the job with get-job-status if you have its id, or ask the user to check the endpoint in the Runpod console.'
      : 'Do not repeat the call yet: check with the matching get- or list- tool whether it took effect.';
  return undefined;
}

/** The envelope for a failed tool result. */
export function toErrorEnvelope(
  result: ToolResult,
  toolName: string,
  idempotent: boolean
): ErrorEnvelope {
  const code: ErrorCode = ambiguousWrite(result, idempotent)
    ? 'outcome_unknown'
    : (result.errorCode ?? codeFromStatus(result));
  const temporary = isTemporary(code, result, idempotent);
  const recovery = recoveryFor(code, toolName, result);
  return {
    code,
    message: MESSAGES[code],
    temporary,
    ...(temporary && result.retryAfterMs && result.retryAfterMs > 0
      ? { retry_after_ms: result.retryAfterMs }
      : {}),
    ...(result.upstream ? { upstream_status: result.status } : {}),
    ...(result.details && Object.keys(result.details).length
      ? { details: result.details }
      : {}),
    ...(recovery ? { recovery } : {}),
  };
}

/** The envelope for a denial by the server's own rate limiter, which answers
 *  before any tool runs. */
export function limiterEnvelope(
  loopBlocked: boolean,
  retryAfterS: number | undefined
): ErrorEnvelope {
  if (loopBlocked)
    return {
      code: 'lookup_loop_blocked',
      message: MESSAGES.lookup_loop_blocked,
      temporary: false,
      recovery:
        'Waiting does not fix this: verify the id with the matching list- tool, or stop polling for a resource that no longer exists.',
    };
  return {
    code: 'rate_limited',
    message: 'Rate limited by this MCP server.',
    temporary: true,
    ...(retryAfterS && retryAfterS > 0
      ? { retry_after_ms: retryAfterS * 1000 }
      : {}),
  };
}
