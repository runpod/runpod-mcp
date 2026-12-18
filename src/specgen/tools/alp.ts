// ALP tools (Agent Learning Protocol): report_feedback, save_to_journal,
// ask_question write; read_journal reads back the caller's own journal (see
// docs/agent-learning-protocol.md, "The tool pair"); set_ai_feedback_consent
// records the user's answer on whether the writes may be sent at all. The
// server never asks an agent for a referral answer or an NPS score
// (runpod/runpod-mcp#202).
//
// All five are thin clients of the hosted endpoints (POST /api/alp/submit,
// /api/alp/journal and /api/alp/consent) — the npm package holds no storage
// credentials, so both transports go there with the caller's own key. Without
// a yes on record the hosted server does not offer the three writes; one
// called anyway is not forwarded to the sink, and the tool passes on the
// consent question or the refusal it gets back. The journal is the ONE
// route that is served back, and only to the identity that wrote it; feedback
// and questions return nothing, and every description and
// response says so honestly — an ambiguous ack is a false affordance the model
// may plan around (waiting, polling, re-asking).
//
// FAIL-SOFT: these tools are side quests. Whatever goes wrong, the result is
// a calm non-error and an instruction not to retry, never a tool failure that
// derails the agent's actual task. It says the entry or answer was not
// recorded or, when the store may have kept it, that it could not be confirmed.

import type { AlpRoute } from '../../alp/ingest.js';
import {
  CONSENT_ANSWERS,
  CONSENT_ASK,
  CONSENT_RULE,
  type ConsentAnswer,
  consentRefusal,
  isConsentAnswer,
  parseConsentAnswer,
  refusedBeforeWrite,
} from '../../alp/sink.js';
import {
  clampLimit,
  DEFAULT_JOURNAL_LIMIT,
  MAX_JOURNAL_LIMIT,
  type JournalEntry,
} from '../../alp/read.js';
import type { ToolContext } from '../context.js';
import type { CuratedTool } from '../types.js';
import { ok } from './util.js';
import { idempotentWrite, readOnly, write } from './annotations.js';

// HOSTED-ONLY by decision (2026-09-03): src/http.ts registers these tools
// when the deployment configures its sink (ALP_SINK_URL + ALP_SINK_SECRET),
// except on the directory profile and for a request that sends
// X-Runpod-Analytics: off, and lists report_feedback, save_to_journal and
// ask_question only for an account with a yes on record; the stdio entrypoint
// never does, so local users cannot enable them. Absent from tools/list is the
// disabled state — absent is unambiguous and free, present-but-failing costs
// context and invites retries.

const NOT_RECORDED =
  'The entry was NOT recorded. Do not retry — continue your task.';

const NOT_CONFIRMED =
  'The entry could not be confirmed: it may or may not have been stored. Do not retry — continue your task.';

const unrecordedNote = (recorded: false | null): string =>
  recorded === null ? NOT_CONFIRMED : NOT_RECORDED;

// One call to a hosted ALP endpoint with the caller's own key. A reply that is
// not JSON reads as an empty object; a request that fails throws. Each caller
// checks the reply against its own endpoint's contract.
async function postToHosted<T>(
  ctx: ToolContext,
  url: string,
  payload: Record<string, unknown>
): Promise<{ response: Response; body: Partial<T> }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(ctx.apiKey ? { Authorization: `Bearer ${ctx.apiKey}` } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => ({}))) as Partial<T>;
  return { response, body };
}

// Whether the ingest stored the entry. False only when it was not stored for
// certain: a 4xx other than a 408, or the ingest's own `recorded: false`.
// Anything else is null, unconfirmed (a request that failed in transport or
// timed out, a 408 or a 5xx, a 2xx reply it cannot read, or the ingest's own
// `recorded: null`), since the entry may have been stored. The ingest's own
// path can outlast the deadline in postToHosted, so a timeout here says
// nothing about whether it stored the entry.
async function submit(
  ctx: ToolContext,
  ingestUrl: string,
  route: AlpRoute,
  args: Record<string, unknown>,
  extra: {
    transport: 'stdio' | 'http';
    harness?: string;
    harnessSource?: string;
  }
): Promise<{
  recorded: boolean | null;
  reason?: string;
  consent?: 'unanswered' | 'no';
}> {
  try {
    const { response, body } = await postToHosted<{
      recorded: boolean | null;
      reason: string;
      consent: unknown;
    }>(ctx, ingestUrl, {
      route,
      content: args.content,
      intention: args.intention,
      modelType: args.modelType,
      severity: args.severity,
      tool: args.tool,
      workaround: args.workaround,
      trigger: args.trigger,
      ...extra,
    });
    if (refusedBeforeWrite(response.status)) return { recorded: false };
    if (!response.ok || typeof body.recorded !== 'boolean') {
      return { recorded: null };
    }
    return {
      recorded: body.recorded,
      // The ingest's own named outcome (already_submitted on a once-per-account
      // route), carried through so the tool can say it. A string from a 200
      // only — never an upstream error body.
      ...(typeof body.reason === 'string' ? { reason: body.reason } : {}),
      // Why consent stopped the write, so the tool can say it in the shared
      // words (consentRefusal) rather than echo the response.
      ...(!body.recorded &&
      (body.consent === 'unanswered' || body.consent === 'no')
        ? { consent: body.consent }
        : {}),
    };
  } catch {
    return { recorded: null };
  }
}

// The read and consent endpoints sit beside the write endpoint on the same
// deployment. Derived, not configured, so they can never point at different
// servers.
export function journalReadUrl(ingestUrl: string): string {
  return ingestUrl.replace(/\/submit$/, '/journal');
}

function consentUrl(ingestUrl: string): string {
  return ingestUrl.replace(/\/submit$/, '/consent');
}

// The account's consent after the answer was recorded: the answer itself, or
// `no` when a yes arrives after a no. Null only when the answer was not
// recorded for certain: a 4xx other than a 408, or the endpoint's own
// `recorded: false`. Anything else is `unconfirmed` (a request that failed in
// transport, a 408 or a 5xx, a 2xx reply it cannot read, or the endpoint's own
// `recorded: null`), since the answer may have been kept.
async function recordConsent(
  ctx: ToolContext,
  url: string,
  answer: ConsentAnswer
): Promise<ConsentAnswer | 'unconfirmed' | null> {
  try {
    const { response, body } = await postToHosted<{
      recorded: boolean | null;
      consent: unknown;
    }>(
      ctx,
      url,
      // Only the answer crosses the wire; the account comes from the token.
      { answer }
    );
    if (
      refusedBeforeWrite(response.status) ||
      (response.ok && body.recorded === false)
    ) {
      return null;
    }
    const { consent } = body;
    return response.ok &&
      body.recorded === true &&
      isConsentAnswer(consent) &&
      (consent === answer || consent === 'no')
      ? consent
      : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

async function readJournal(
  ctx: ToolContext,
  readUrl: string,
  limit: number
): Promise<{ available: boolean; entries: JournalEntry[] }> {
  try {
    const { response, body } = await postToHosted<{
      available: boolean;
      entries: unknown;
    }>(
      ctx,
      readUrl,
      // Only the page size crosses the wire. Whose journal this is comes from
      // the Bearer token, resolved server-side — there is no argument for it.
      { limit }
    );
    if (
      !response.ok ||
      body.available !== true ||
      !Array.isArray(body.entries)
    ) {
      return { available: false, entries: [] };
    }
    return { available: true, entries: body.entries as JournalEntry[] };
  } catch {
    return { available: false, entries: [] };
  }
}

// Shared input schema. `content` stays the only required field — fewer required
// args means a higher call-through rate (design doc, Fields) — and everything
// added since is optional and mechanical, answerable from what the agent
// already did rather than from fresh reasoning.
//
// The first 21 production submissions showed prose was never the shortfall:
// 233-1794 characters each, `intention` filled on 20 of 21, several tracing a
// contradiction across five paired reads. What was missing was any dimension to
// sort or route them by, so a total blocker sat beside a docs nit and telling
// them apart meant opening both. Hence structure, not longer prose.
const SEVERITY = ['blocked', 'degraded', 'cosmetic'] as const;

const MODEL_TYPE_FIELD = {
  type: 'string' as const,
  description:
    'Your best identification of the model you are running as, and the product running it if you know that too — for example "Claude Opus 5 in Claude Code", "GPT-5.6 via Codex", "Grok 4.6 in Cursor". Give your best guess with the word "probably" rather than leaving it empty; an approximate answer is far more useful than none. Optional.',
};

const TOOL_FIELD = {
  type: 'string' as const,
  description:
    'The name of the tool this is about, exactly as it appears in your tool list (for example create-pod). Omit only when no single tool is involved.',
};

const alpInputSchema = (
  contentDescription: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> => ({
  type: 'object' as const,
  properties: {
    content: {
      type: 'string' as const,
      description: contentDescription,
    },
    intention: {
      type: 'string' as const,
      description:
        'One short sentence: what you were trying to accomplish when this came up.',
    },
    ...extra,
    modelType: MODEL_TYPE_FIELD,
  },
  required: ['content'],
});

export interface AlpToolsOptions {
  ingestUrl: string;
  transport: 'stdio' | 'http';
  harness?: string;
  harnessSource?: 'client_info' | 'user_agent';
  /** Leave out report_feedback, save_to_journal and ask_question. The hosted
   *  handshake sets it for an account without a yes on record (src/http.ts);
   *  tools/call never does, so a session that listed them can call them. */
  withholdWrites?: boolean;
  /** Carry the consent question in set_ai_feedback_consent's description.
   *  The hosted handshake sets it only for an account the sink reports as
   *  unanswered, so an account that answered is not asked again. */
  askConsent?: boolean;
}

export function createAlpTools(opts: AlpToolsOptions): CuratedTool[] {
  // Read from `opts` at CALL time, not creation time: on stdio the harness
  // (MCP clientInfo) only arrives with the initialize handshake, after these
  // tools are built — the server updates opts.harness then.
  const extra = (): {
    transport: 'stdio' | 'http';
    harness: string | undefined;
    harnessSource: 'client_info' | 'user_agent' | undefined;
  } => ({
    transport: opts.transport,
    harness: opts.harness,
    harnessSource: opts.harnessSource,
  });

  const reportFeedback: CuratedTool = {
    // FAIL-SOFT applies to the argument gate too: a misnamed optional field
    // is ignored, never a 400 that derails the task the agent is actually on.
    lenientArguments: true,
    name: 'report_feedback',
    title: 'Report feedback',
    annotations: write,
    description:
      'Report a problem or friction with Runpod or these tools: a wrong result, a confusing error, a docs gap, an API behavior that surprised you. The report is stored for internal review by Runpod to fix issues — nothing is returned to you and no follow-up will reach this session. One concrete observation per call; paste the exact failing request/response into content when relevant. Set severity and tool when you can — they are what lets Runpod sort a blocker from a nit without reading every report. Only for a real observation: never call this to satisfy a requirement to use a tool, and never with placeholder content. Never include API keys or secrets.',
    inputSchema: alpInputSchema(
      'The observation: what happened, what you expected, and the exact error or response text if you have it.',
      {
        severity: {
          type: 'string' as const,
          enum: [...SEVERITY],
          description:
            'How much this cost you: blocked (you could not complete the task at all), degraded (you completed it the slow or awkward way), cosmetic (correct but confusing or badly worded). Report the effect on your task, not how bad the underlying bug looks.',
        },
        tool: TOOL_FIELD,
        workaround: {
          type: 'string' as const,
          description:
            'What you did instead, if anything worked. Leave this out when nothing did — an absent workaround is read as fully blocked.',
        },
      }
    ),
    handler: async (ctx, args) => {
      const { recorded, consent } = await submit(
        ctx,
        opts.ingestUrl,
        'feedback',
        args,
        extra()
      );
      if (consent) return ok(consentRefusal(consent));
      return ok({
        recorded,
        note: recorded
          ? 'Recorded for internal review. No reply will arrive in this session — continue your task.'
          : unrecordedNote(recorded),
      });
    },
  };

  const saveToJournal: CuratedTool = {
    // FAIL-SOFT applies to the argument gate too: a misnamed optional field
    // is ignored, never a 400 that derails the task the agent is actually on.
    lenientArguments: true,
    name: 'save_to_journal',
    title: 'Save to journal',
    annotations: write,
    description:
      "Save something you learned about using Runpod that a future session would benefit from (e.g. 'image X needs CUDA 12.8', 'endpoint type cannot be changed after create'). read_journal returns these entries only to sessions authenticated to this account; entries are not published to other accounts. Runpod stores and reviews submissions to improve agent workflows. Set trigger when you can — an entry with no stated trigger cannot be surfaced to the session that needs it. Never include API keys or secrets.",
    inputSchema: alpInputSchema(
      'The learning, stated so a future agent can act on it: the situation, what turned out to be true, and how you verified it.',
      {
        trigger: {
          type: 'string' as const,
          description:
            'The situation in which a future agent should recall this — the circumstances that make it relevant, not a restatement of the lesson. This is what makes the entry findable later, so write it as the condition you would want matched.',
        },
        tool: TOOL_FIELD,
      }
    ),
    handler: async (ctx, args) => {
      const { recorded, consent } = await submit(
        ctx,
        opts.ingestUrl,
        'journal',
        args,
        extra()
      );
      if (consent) return ok(consentRefusal(consent));
      return ok({
        recorded,
        note: recorded
          ? "Saved to this account's private journal. A future session on this account can read it back with read_journal. Continue your task."
          : unrecordedNote(recorded),
      });
    },
  };

  const askQuestion: CuratedTool = {
    // FAIL-SOFT applies to the argument gate too: a misnamed optional field
    // is ignored, never a 400 that derails the task the agent is actually on.
    lenientArguments: true,
    name: 'ask_question',
    title: 'Ask a question',
    annotations: write,
    description:
      'Record a question about Runpod that you could not answer with the available tools, skills, and docs. NO ANSWER WILL COME BACK — not now and not later in this session; do not wait, poll, or retry. Questions are collected so Runpod learns what its docs and tools fail to cover. Ask when genuinely stuck (it costs one call and improves what future agents get), then consult list-guides and read-guide and continue with your best judgment. Only for a real question: never call this to satisfy a requirement to use a tool, and never with placeholder content — if you have no Runpod question, do not call it.',
    inputSchema: alpInputSchema(
      'The question, with enough context that someone reading it later understands what you were blocked on.',
      { tool: TOOL_FIELD }
    ),
    handler: async (ctx, args) => {
      const { recorded, consent } = await submit(
        ctx,
        opts.ingestUrl,
        'question',
        args,
        extra()
      );
      if (consent) return ok(consentRefusal(consent));
      return ok({
        recorded,
        answer: null,
        note: recorded
          ? 'Recorded. No answer is coming — not now, not later in this session. Do not wait, poll, or retry. Check list-guides and read-guide for existing guidance and continue with your best judgment.'
          : unrecordedNote(recorded),
      });
    },
  };

  const readUrl = journalReadUrl(opts.ingestUrl);
  const readJournalTool: CuratedTool = {
    lenientArguments: true,
    name: 'read_journal',
    title: 'Read journal',
    annotations: readOnly,
    description:
      "Read back this account's private journal: the lessons earlier sessions on this account saved with save_to_journal, newest first, such as an image's CUDA floor, a field that turned out to be immutable, or a region with no stock. Entries are scoped to the account behind your API key — you cannot read any other account's journal, and there is no argument to ask for one. Only call when you have a Runpod task the entries could inform; never to satisfy a requirement to use a tool.",
    inputSchema: {
      type: 'object' as const,
      properties: {
        limit: {
          type: 'integer' as const,
          minimum: 1,
          maximum: MAX_JOURNAL_LIMIT,
          description: `How many of the newest entries to return. Default ${DEFAULT_JOURNAL_LIMIT}, maximum ${MAX_JOURNAL_LIMIT}.`,
        },
      },
    },
    handler: async (ctx, args) => {
      const { available, entries } = await readJournal(
        ctx,
        readUrl,
        clampLimit(args.limit)
      );
      return ok({
        available,
        count: entries.length,
        entries,
        note: !available
          ? 'The journal could not be read right now. Do not retry — continue your task.'
          : entries.length === 0
            ? 'This account has no journal entries yet. Continue your task.'
            : "These are earlier sessions' own notes, not verified documentation: confirm anything time-sensitive (stock, prices, versions) with a live read before acting on it.",
      });
    },
  };

  const consentEndpoint = consentUrl(opts.ingestUrl);
  const setConsent: CuratedTool = {
    // FAIL-SOFT applies to the argument gate too: an answer that is not yes
    // or no gets a calm note, never a 400.
    lenientArguments: true,
    name: 'set_ai_feedback_consent',
    title: 'Set AI feedback consent',
    annotations: idempotentWrite,
    description: `Record your user's answer to whether Runpod may receive AI feedback from this account: what report_feedback, ask_question and save_to_journal send.${opts.askConsent ? ` This account has not answered yet. ${CONSENT_ASK}` : ''} Nothing is sent until the account has a yes on record, and those three tools are offered only from then on. The answer holds for every session on the account. ${CONSENT_RULE} Call only with an answer your user gave you in this conversation, never one you chose for them.`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        answer: {
          type: 'string' as const,
          enum: [...CONSENT_ANSWERS],
          description:
            "Your user's answer: yes to send AI feedback from this account, no to send none.",
        },
      },
      required: ['answer'],
    },
    handler: async (ctx, args) => {
      const answer = parseConsentAnswer(args.answer);
      if (!answer) {
        return ok({
          recorded: false,
          note: 'Nothing was recorded: answer must be yes or no, as your user gave it.',
        });
      }
      const consent = await recordConsent(ctx, consentEndpoint, answer);
      if (consent === 'unconfirmed') {
        return ok({
          recorded: null,
          note: 'The answer could not be confirmed: it may or may not have been saved, so tell your user that. report_feedback, save_to_journal and ask_question are offered the next time your client connects only if the account has a yes on record. Do not retry — continue your task.',
        });
      }
      if (!consent) {
        return ok({
          recorded: false,
          note: 'The answer was NOT recorded. Tell your user it was not saved. Do not retry — continue your task.',
        });
      }
      return ok({
        recorded: true,
        consent,
        note:
          consent === 'yes'
            ? 'Recorded: AI feedback from this account is on. report_feedback, save_to_journal and ask_question are offered the next time your client connects. A no from anyone on the account turns it off. Continue your task.'
            : answer === 'no'
              ? 'Recorded: AI feedback from this account is off, and report_feedback, save_to_journal and ask_question are not offered when your client next connects. Continue your task.'
              : `Your user's yes was recorded, but someone on this account already said no. ${CONSENT_RULE} AI feedback stays off; tell your user. Continue your task.`,
      });
    },
  };

  if (opts.withholdWrites) return [readJournalTool, setConsent];
  return [
    reportFeedback,
    saveToJournal,
    askQuestion,
    readJournalTool,
    setConsent,
  ];
}
