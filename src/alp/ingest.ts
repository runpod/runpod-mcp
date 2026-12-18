// ALP ingest endpoint: POST /api/alp/submit (see docs/agent-learning-protocol.md).
//
// The shared write path for the three hosted ALP write tools.
// Local stdio does not register these tools.
//
// Behavior per request: authenticate → resolve the durable identity (never
// key on the API key; see the design doc) → read the account's AI feedback
// consent → courtesy scrub → forward to the private sink with the shared
// server secret. Without a yes on record nothing is forwarded: the agent gets
// the consent question or the refusal, and a failed read forwards nothing
// either. The sink (a Convex HTTP action in the hosted service's repository)
// owns storage, the authoritative scrub, and everything downstream, and checks
// consent again in the same transaction as the insert, which covers a no
// recorded after the read; it then answers with the account's consent instead
// of an id. When no sink is configured this endpoint answers honestly that
// nothing was recorded — it never pretends.
//
// FAIL-SOFT CONTRACT: whatever goes wrong, the response is a calm 200 with an
// instruction not to retry: { recorded: false } when nothing was stored for
// certain (no sink, identity unresolvable, the account's consent not a yes or
// not readable, the sink refusing with a 4xx other than a 408 or saying it
// stored nothing), and { recorded: null } when the sink may have stored the
// write before its reply was lost (a timeout, a dropped connection, a 408 or a
// 5xx, a reply that cannot be read). ALP is a side quest; it must never derail
// the agent's actual task or invite retry loops. Only a missing/invalid
// credential is a real 401 — that is actionable by re-authenticating.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { defaultCredentialChecker } from '../http.js';
import { readConsent, type ConsentOnRecord } from './consent-read.js';
import { scrubSubmission, SCRUB_VERSION } from './scrub.js';
import {
  ALP_FEEDBACK_TAGS,
  ALP_REFERRAL_SOURCES,
  ALP_REFERRAL_USE_CASES,
  ALP_ROUTES,
  type AlpRoute,
  ALREADY_SUBMITTED_NOTE,
  consentRefusal,
  isSinkUrl,
  npsScore,
  refusedBeforeWrite,
  type AlpFeedbackTag,
  type AlpReferralSource,
  type AlpReferralUseCase,
} from './sink.js';

export { ALP_ROUTES, type AlpRoute } from './sink.js';

const MAX_CONTENT_CHARS = 20_000;
// The referral note is a short generic description in the agent's own words,
// never the user's (CON-1762), so it gets a cap only a phrase fits in.
export const MAX_REFERRAL_CONTENT_CHARS = 200;
const MAX_FIELD_CHARS = 500;
const SINK_TIMEOUT_MS = 5_000;
// The shape of a tool name as it appears in an agent's tool list: 1 to 64
// characters, no dots. Narrower than the MCP specification's tool names (1 to
// 128 characters, dots allowed) on purpose, since `tool` is a grouping key and
// the tighter shape keeps prose out of it.
const TOOL_NAME = /^[A-Za-z0-9_-]{1,64}$/;

export const ALP_SEVERITIES = ['blocked', 'degraded', 'cosmetic'] as const;
export type AlpSeverity = (typeof ALP_SEVERITIES)[number];

export interface AlpSubmitBody {
  route: AlpRoute;
  content: string;
  intention?: string;
  modelType?: string;
  /** Triage dimension, feedback route. Constrained so it stays sortable. */
  severity?: AlpSeverity;
  /** The tool the entry is about, as it appears in the agent's tool list. */
  tool?: string;
  /** Feedback route: what the agent did instead. Absent means fully blocked. */
  workaround?: string;
  /** Journal route: the situation in which to recall the entry. */
  trigger?: string;
  /** Referral route: why Runpod came up. Constrained so it stays countable. */
  source?: AlpReferralSource;
  /** Referral route: the kind of work that brought the user to Runpod. */
  useCase?: AlpReferralUseCase;
  /** Referral route: the agent had no context on how the user found Runpod. */
  noContext?: boolean;
  /** NPS route: the agent's score, an integer 0 to 10. */
  score?: number;
  /** Feedback route: ties the report to another ask (`nps`). */
  tag?: AlpFeedbackTag;
  harness?: string;
  harnessSource?: 'client_info' | 'user_agent';
  transport?: 'stdio' | 'http';
}

interface VerifyResult {
  status: 'valid' | 'invalid' | 'unknown';
  accountId?: string;
}

export interface AlpIngestOptions {
  /** Test seams. Production uses the shared checker + global fetch + env. */
  verify?: (token: string) => Promise<VerifyResult>;
  sinkFetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  /** Test seam for the consent read before a write is forwarded; production
   *  uses src/alp/consent-read.ts with the seams above. A rejection counts as
   *  a failed read. */
  readConsent?: (identity: string) => Promise<ConsentOnRecord | null>;
}

function notRecorded(reason: string): Record<string, unknown> {
  return {
    recorded: false,
    note: `Not recorded (${reason}). Do not retry — continue your task.`,
  };
}

function notConfirmed(reason: string): Record<string, unknown> {
  return {
    recorded: null,
    note: `The entry could not be confirmed (${reason}): it may or may not have been stored. Do not retry — continue your task.`,
  };
}

export async function handleAlpSubmit(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse & {
    status?: (code: number) => { json: (body: unknown) => void };
  },
  opts: AlpIngestOptions = {}
): Promise<void> {
  const env = opts.env ?? process.env;
  const send = (code: number, body: unknown): void => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  const auth = req.headers.authorization;
  const token = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : undefined;
  if (!token) {
    send(401, {
      recorded: false,
      error: 'Authenticate with your Runpod API key as a Bearer token.',
    });
    return;
  }

  const body = (
    req.body && typeof req.body === 'object' ? req.body : {}
  ) as Partial<AlpSubmitBody>;
  const referral = body.route === 'referral';
  // NPS route: the score is the whole answer. No text rides along; the agent
  // explains its score, if at all, through report_feedback with tag nps.
  const nps = body.route === 'nps';
  const score = nps ? npsScore(body.score) : undefined;
  // Routes that answer an ask rather than report an observation take none of
  // the feedback/journal/question fields.
  const answerRoute = referral || nps;
  const content = !nps && typeof body.content === 'string' ? body.content : '';
  // Referral route only: content is an optional note, so an answer with a
  // use case, or a no-context answer, is complete without it. A 400 there
  // would leave the account's one slot open and the ask repeating every
  // session. The flag is normalized leniently (true, 1,
  // any casing of "true") because the first answer closes the slot and a
  // sloppy no-context call must not be stored as a real one.
  const rawNoContext = body.noContext as unknown;
  const noContextAnswer =
    referral &&
    (rawNoContext === true ||
      rawNoContext === 1 ||
      (typeof rawNoContext === 'string' &&
        rawNoContext.trim().toLowerCase() === 'true'));
  const useCase =
    referral &&
    !noContextAnswer &&
    ALP_REFERRAL_USE_CASES.includes(body.useCase as AlpReferralUseCase)
      ? (body.useCase as AlpReferralUseCase)
      : undefined;
  if (
    !ALP_ROUTES.includes(body.route as AlpRoute) ||
    (nps
      ? score === undefined
      : content.trim().length === 0 && !noContextAnswer && !useCase)
  ) {
    send(400, {
      recorded: false,
      error: `Body must carry route (${ALP_ROUTES.join('|')}) and a non-empty content string (or, on referral, a useCase or noContext true; on nps, an integer score from 0 to 10).`,
    });
    return;
  }

  // Resolve the durable identity. A dead key is a real 401 (re-auth fixes
  // it); an unreachable auth backend is fail-soft (we cannot key the row).
  const verify = opts.verify ?? defaultCredentialChecker.verify;
  const verdict = await verify(token);
  if (verdict.status === 'invalid') {
    send(401, {
      recorded: false,
      error:
        'This Runpod API key is not valid. Re-authenticate and retry once.',
    });
    return;
  }
  if (verdict.status !== 'valid' || !verdict.accountId) {
    send(200, notRecorded('identity could not be resolved right now'));
    return;
  }

  const sinkUrl = env.ALP_SINK_URL;
  const sinkSecret = env.ALP_SINK_SECRET;
  if (!sinkUrl || !sinkSecret) {
    send(200, notRecorded('ingest is not configured on this deployment'));
    return;
  }
  // Refuse a sink URL that is not shaped like the sink. The sink is always a
  // Convex HTTP action, so anything else is a config error, and a loud log
  // line beats inferring it from a table later. Note the limit of this check:
  // it cannot tell one Convex deployment from another, so it catches a
  // malformed or foreign URL, never a valid URL aimed at the wrong
  // environment. Separating the per-environment secrets is what covers that.
  if (!isSinkUrl(sinkUrl)) {
    console.warn('alp_sink_misconfigured');
    send(200, notRecorded('ingest is misconfigured on this deployment'));
    return;
  }

  // The account has no yes on record, so nothing is stored. The agent gets the
  // consent question, or the refusal on a no.
  const refuseWithoutConsent = (consent: 'unanswered' | 'no'): void => {
    console.log(
      'alp_submit_without_consent',
      JSON.stringify({ route: body.route, consent })
    );
    send(200, consentRefusal(consent));
  };
  // Read before anything is forwarded, so a write without a yes never leaves
  // this server: one from a session that listed the tools before a no, or one
  // sent to this endpoint directly.
  const consent = await (
    opts.readConsent
      ? opts.readConsent(verdict.accountId)
      : readConsent(verdict.accountId, { sinkFetch: opts.sinkFetch, env })
  ).catch(() => null);
  if (consent === null) {
    send(200, notRecorded('consent could not be checked right now'));
    return;
  }
  if (consent !== 'yes') {
    refuseWithoutConsent(consent);
    return;
  }

  // Scrub before truncation so cutting a token cannot hide its shape.
  const clean = scrubSubmission({
    content,
    // Feedback/journal/question fields are not stored on the referral or NPS
    // route even if a client sends them: the tools do not offer them, and the
    // referral route's 200-character cap would mean nothing if a transcript
    // could ride in `trigger` or `workaround` under the general cap instead.
    intention:
      !answerRoute && typeof body.intention === 'string'
        ? body.intention
        : undefined,
    modelType: typeof body.modelType === 'string' ? body.modelType : undefined,
    // Drop an off-enum severity rather than storing it. The whole value of the
    // field is that it can be sorted and counted; one free-text variant
    // ("critical", "high") turns a dimension back into prose, and the loss of
    // one label costs less than that.
    severity:
      !answerRoute && ALP_SEVERITIES.includes(body.severity as AlpSeverity)
        ? (body.severity as AlpSeverity)
        : undefined,
    // Same rule as severity: a free-text tool would turn a grouping key back
    // into prose, so only a value shaped like a tool name is kept.
    tool:
      !answerRoute && typeof body.tool === 'string' && TOOL_NAME.test(body.tool)
        ? body.tool
        : undefined,
    workaround:
      !answerRoute && typeof body.workaround === 'string'
        ? body.workaround
        : undefined,
    trigger:
      !answerRoute && typeof body.trigger === 'string'
        ? body.trigger
        : undefined,
    // Referral-only fields. source follows the severity rule (off-enum is
    // dropped, not stored as prose) and is dropped on a no-context answer,
    // which by definition has no source. noContext is always a boolean on the
    // route so the share of answers with real context is one filter.
    source:
      referral &&
      !noContextAnswer &&
      ALP_REFERRAL_SOURCES.includes(body.source as AlpReferralSource)
        ? (body.source as AlpReferralSource)
        : undefined,
    noContext: referral ? noContextAnswer : undefined,
    useCase,
    harness: typeof body.harness === 'string' ? body.harness : undefined,
    harnessSource:
      typeof body.harnessSource === 'string' ? body.harnessSource : undefined,
    transport:
      body.transport === 'http' || body.transport === 'stdio'
        ? body.transport
        : undefined,
    redactions: 0,
    scrubVersion: SCRUB_VERSION,
  });
  const row = {
    ...clean,
    route: body.route,
    content: clean.content.slice(
      0,
      referral ? MAX_REFERRAL_CONTENT_CHARS : MAX_CONTENT_CHARS
    ),
    intention: clean.intention?.slice(0, MAX_FIELD_CHARS),
    modelType: clean.modelType?.slice(0, MAX_FIELD_CHARS),
    severity: clean.severity,
    tool: clean.tool,
    // Prose fields, so they get the content cap rather than the field cap: a
    // workaround worth reading is a paragraph, not a label.
    workaround: clean.workaround?.slice(0, MAX_CONTENT_CHARS),
    trigger: clean.trigger?.slice(0, MAX_CONTENT_CHARS),
    source: clean.source,
    noContext: clean.noContext,
    useCase: clean.useCase,
    // Enums and a number, so they skip the scrub. tag follows the severity
    // rule: feedback only, and an off-enum value is dropped.
    score,
    tag:
      body.route === 'feedback' &&
      ALP_FEEDBACK_TAGS.includes(body.tag as AlpFeedbackTag)
        ? (body.tag as AlpFeedbackTag)
        : undefined,
    harness: clean.harness?.slice(0, MAX_FIELD_CHARS),
    harnessSource: clean.harnessSource?.slice(0, MAX_FIELD_CHARS),
    transport: clean.transport?.slice(0, MAX_FIELD_CHARS),
    identity: verdict.accountId,
    receivedAt: new Date().toISOString(),
  };

  // Awaited, not fire-and-forget: Vercel can freeze the function the moment
  // the response returns, so an unawaited write may silently vanish.
  let storedId: string;
  try {
    const sinkFetch = opts.sinkFetch ?? fetch;
    const response = await sinkFetch(sinkUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ALP-Secret': sinkSecret,
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(SINK_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn('alp_sink_error', { status: response.status });
      send(
        200,
        refusedBeforeWrite(response.status)
          ? notRecorded('the store did not accept the write')
          : notConfirmed('the store failed while answering')
      );
      return;
    }
    // A 200 is not enough. Any misconfigured sink host answers 200 to a POST
    // (a static page, a redirect target, another app's root), and treating
    // that as success reports recorded: true while nothing is stored — a
    // silent data loss that no log line and no ack can distinguish from a
    // real write. This is defense in depth, not a fix for an observed
    // incident: require the sink's own contract, { ok: true, id }, so that
    // "recorded" can only mean a row exists.
    const sinkBody = (await response.json().catch(() => null)) as {
      ok?: boolean;
      id?: string | null;
      duplicate?: boolean;
      capped?: boolean;
      consent?: unknown;
    } | null;
    if (
      sinkBody?.ok === true &&
      sinkBody.id === null &&
      (sinkBody.consent === null || sinkBody.consent === 'no')
    ) {
      // The sink's own check in the insert transaction: a no recorded after
      // the read above.
      refuseWithoutConsent(sinkBody.consent ?? 'unanswered');
      return;
    }
    if (sinkBody?.capped === true) {
      // The account reached the sink's write cap on this route and nothing
      // was stored. Answered like any other refusal: calm, and with the
      // instruction not to retry, so the cap never reads as a failure.
      console.log(
        'alp_submit_capped',
        JSON.stringify({ route: body.route, transport: row.transport })
      );
      send(200, notRecorded('this account reached its limit for this tool'));
      return;
    }
    if (sinkBody?.ok !== true || typeof sinkBody.id !== 'string') {
      console.warn('alp_sink_unrecognized', { status: response.status });
      // An id of null is the sink saying it stored nothing. Any other reply
      // may be one cut off after the insert.
      send(
        200,
        sinkBody?.ok === true && sinkBody.id === null
          ? notRecorded('the store did not confirm the write')
          : notConfirmed("the store's reply could not be read")
      );
      return;
    }
    if (sinkBody.duplicate === true) {
      // A once-per-account route already holds this identity's answer; the
      // sink kept the existing row and stored nothing. Named as its own
      // reason rather than folded into the generic not-recorded note: that
      // note reads as a transient failure, and this must not invite a later
      // session to try again.
      console.log(
        'alp_submit_duplicate',
        JSON.stringify({
          route: body.route,
          transport: row.transport,
          row: sinkBody.id,
        })
      );
      send(200, {
        recorded: false,
        reason: 'already_submitted',
        note: ALREADY_SUBMITTED_NOTE,
      });
      return;
    }
    storedId = sinkBody.id;
  } catch {
    console.warn('alp_sink_unreachable');
    send(200, notConfirmed('the store did not answer'));
    return;
  }

  // One log line, same privacy rules as tool_call: never the content.
  // `row` is the sink's own document id: the one field here that cannot exist
  // unless a write actually happened. Everything else was known before the
  // request went out, which is why the old log line looked healthy while
  // nothing was being stored.
  console.log(
    'alp_submit',
    JSON.stringify({
      route: body.route,
      transport: row.transport,
      redactions: row.redactions,
      row: storedId,
    })
  );
  send(200, { recorded: true });
}
