// The ALP constants and sink address that more than one side needs: the
// hosted server, the Convex functions, and the tool definitions. This module
// imports nothing, so anything can import it without a cycle; the ingest
// handler cannot play that role because it imports src/http.ts.

// Every ALP route. The Convex validators are built from this list.
export const ALP_ROUTES = [
  'feedback',
  'journal',
  'nps',
  'question',
  'referral',
] as const;
export type AlpRoute = (typeof ALP_ROUTES)[number];

// Routes that take ONE answer per account, ever (design doc, "RT4" and
// "RT5"). The Convex mutation dedupes on this list and /alp/answered
// validates against it. A new one is a literal added here, in the
// `oncePerAccountRoute` Convex validator, and in the route lists, plus the
// tool itself and its own hasAnswered call.
export const ONCE_PER_ACCOUNT_ROUTES = ['nps', 'referral'] as const;
export type OncePerAccountRoute = (typeof ONCE_PER_ACCOUNT_ROUTES)[number];

export function isOncePerAccountRoute(
  route: unknown
): route is OncePerAccountRoute {
  return (ONCE_PER_ACCOUNT_ROUTES as readonly unknown[]).includes(route);
}

// What the agent reads when a once-per-account route already holds its
// answer. The ingest sends it and the tool says it; one sentence, one place.
export const ALREADY_SUBMITTED_NOTE =
  'This account has already made this one-time submission; nothing new was stored. Do not call this again on this account — continue your task.';

// AI feedback consent: an account's answer to whether Runpod may receive what
// its agents write for it (reports, questions, journal lessons). The sink
// stores a submission only with a yes on record, and a no from anyone on the
// account stops it for the whole account: a later yes does not undo a no.
// The Convex validators are built from these lists.
export const CONSENT_ANSWERS = ['yes', 'no'] as const;
export type ConsentAnswer = (typeof CONSENT_ANSWERS)[number];

export function isConsentAnswer(value: unknown): value is ConsentAnswer {
  return (CONSENT_ANSWERS as readonly unknown[]).includes(value);
}

/** An answer as an agent may send it (" Yes "), or undefined when it is not
 *  a yes or a no. The consent endpoint and the consent tool both read answers
 *  through this, so the two cannot accept different spellings. */
export function parseConsentAnswer(value: unknown): ConsentAnswer | undefined {
  const answer = typeof value === 'string' ? value.trim().toLowerCase() : value;
  return isConsentAnswer(answer) ? answer : undefined;
}

/** Whether the HTTP status of a failed write proves nothing was stored: a
 *  4xx (a bad request, a rejected key, a rate limit) is a refusal sent
 *  instead of carrying the request out. A 408 is the exception: it reports a
 *  timeout, not a decision, and a proxy in front of the store can send one
 *  after the store kept the write. The submit and consent endpoints and the
 *  tools that call them all judge a failed write through this, so none of
 *  them can read a status differently. */
export function refusedBeforeWrite(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408;
}

// How an answer reached the server, stored with it. `agent`: the user's agent
// relayed it through set_ai_feedback_consent. Another way of asking, such as a
// console page, adds its own value here, so the answers stay told apart.
export const CONSENT_SOURCES = ['agent'] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

export function isConsentSource(value: unknown): value is ConsentSource {
  return (CONSENT_SOURCES as readonly unknown[]).includes(value);
}

// What the agent puts to its user while the account has no answer on record:
// the handshake offers it to such an account, and the ingest returns it for a
// write when its consent read before forwarding finds no answer. The sink's
// reply to a forwarded write that finds none is the backstop.
export const CONSENT_QUESTION =
  'Runpod can receive what I write for it from your account: reports when its tools or docs get in my way, questions its docs did not answer, and lessons I save for later sessions. Each one says what it is about, and may add one sentence on what I was trying to do and which model I run on. Send them from now on? You can turn this off at any time.';

// When an agent may put the question, said the same way in the briefing and in
// the consent tool's description.
export const CONSENT_ASK = `When you have a real observation or question for Runpod, or your user asks about AI feedback, you may put this question to them: "${CONSENT_QUESTION}"`;

// The one sentence that tells agents how an account's answers combine. The
// sink decides it; this only says it, wherever an agent reads the rule.
export const CONSENT_RULE =
  'A no from anyone on the account stops AI feedback for the whole account, and a later yes does not undo it.';

const CONSENT_NEEDED_NOTE =
  'Nothing was stored: this account has not said whether Runpod may receive AI feedback. Ask your user the question, record their answer with set_ai_feedback_consent, and call this tool again only after a yes. If nobody can answer in this conversation, send nothing and continue your task.';

const CONSENT_DECLINED_NOTE =
  'Nothing was stored: this account has said no to AI feedback. Do not retry, and do not call this tool again in this session.';

/** What the ingest answers, and a write tool says, when consent stops a
 *  write: the question while the account has no answer, the refusal on a no. */
export function consentRefusal(
  consent: 'unanswered' | 'no'
):
  | { recorded: false; consent: 'no'; note: string }
  | { recorded: false; consent: 'unanswered'; question: string; note: string } {
  return consent === 'no'
    ? { recorded: false, consent, note: CONSENT_DECLINED_NOTE }
    : {
        recorded: false,
        consent,
        question: CONSENT_QUESTION,
        note: CONSENT_NEEDED_NOTE,
      };
}

// Referral route: why Runpod came up. Constrained like severity so it counts.
// Lives here, not in ingest.ts, so the tool file can import it without
// pulling the ingest handler (and its import of src/http.ts) into a cycle.
export const ALP_REFERRAL_SOURCES = [
  'searched',
  'user_named',
  'recommended',
  'other',
] as const;
export type AlpReferralSource = (typeof ALP_REFERRAL_SOURCES)[number];

// Referral route: the kind of work that brought the user to Runpod. A
// category instead of the user's words, so nothing they typed is stored.
export const ALP_REFERRAL_USE_CASES = [
  'inference',
  'fine_tuning',
  'training',
  'image_video_generation',
  'dev_environment',
  'batch_processing',
  'other',
] as const;
export type AlpReferralUseCase = (typeof ALP_REFERRAL_USE_CASES)[number];

// Feedback route: an optional label that ties a report to another ask. `nps`
// marks the agent's explanation of the score it gave with rate_nps_score.
export const ALP_FEEDBACK_TAGS = ['nps'] as const;
export type AlpFeedbackTag = (typeof ALP_FEEDBACK_TAGS)[number];

// Legacy: the tools whose successful calls counted toward the agent NPS ask,
// removed with it (design doc, "RT5"). Nothing counts them any more; the list
// stays exported from @runpod/mcp-server/alp.
export const CREATION_TOOLS = [
  'create-pod',
  'create-endpoint',
  'deploy-hub-repo',
  'create-cluster',
] as const;
export type CreationTool = (typeof CREATION_TOOLS)[number];

export function isCreationTool(tool: unknown): tool is CreationTool {
  return (CREATION_TOOLS as readonly unknown[]).includes(tool);
}

/** NPS route: an integer 0 to 10, as a number or a numeric string. Anything
 *  else is not a score, so the caller stores nothing rather than a guess. */
export function npsScore(value: unknown): number | undefined {
  const n =
    typeof value === 'string' && value.trim() !== ''
      ? Number(value.trim())
      : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 10
    ? n
    : undefined;
}

/** The sink is a Convex HTTP action, always. Anything else is a typo. */
export function isSinkUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      url.hostname.endsWith('.convex.site') &&
      url.pathname === '/alp/submit'
    );
  } catch {
    return false;
  }
}

/** A sibling route on the same deployment as the configured submit URL.
 *  Derived, never configured, so no second variable can point elsewhere. */
export function sinkRouteUrl(submitUrl: string, path: string): string | null {
  if (!isSinkUrl(submitUrl)) return null;
  const url = new URL(submitUrl);
  url.pathname = path;
  return url.toString();
}
