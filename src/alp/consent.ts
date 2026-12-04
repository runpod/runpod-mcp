// AI feedback consent (see docs/agent-learning-protocol.md, "Nothing is sent
// without a yes"). POST /api/alp/consent records an account's answer for
// set_ai_feedback_consent. The sink checks the answers on record each time it
// stores a submission (src/alp/ingest.ts).
//
// ONE ANSWER PER ACCOUNT. The answer is keyed on the identity resolved from
// the caller's Bearer key, exactly as submissions are, so it holds for every
// key and every session on the account, and the question is asked once. The
// request body is read for `answer` and nothing else. The sink keeps every
// answer with how it arrived, and a no from anyone on the account stops AI
// feedback for the whole account: a later yes is kept but does not undo it.
//
// FAIL-SOFT, NEVER A FALSE ACK. A write the store does not confirm is
// reported as not recorded, never as kept.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { defaultCredentialChecker } from '../http.js';
import { isConsentAnswer, sinkRouteUrl } from './sink.js';

const SINK_TIMEOUT_MS = 5_000;

interface VerifyResult {
  status: 'valid' | 'invalid' | 'unknown';
  accountId?: string;
}

export interface AlpConsentOptions {
  /** Test seams. Production uses the shared checker + global fetch + env. */
  verify?: (token: string) => Promise<VerifyResult>;
  sinkFetch?: typeof fetch;
  env?: Record<string, string | undefined>;
}

function notRecorded(reason: string): Record<string, unknown> {
  return {
    recorded: false,
    note: `The answer was NOT recorded (${reason}). Tell your user it was not saved. Do not retry — continue your task.`,
  };
}

export async function handleAlpConsent(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
  opts: AlpConsentOptions = {}
): Promise<void> {
  const env = opts.env ?? process.env;
  const send = (code: number, body: unknown) => {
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

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
    answer?: unknown;
  };
  const answer =
    typeof body.answer === 'string'
      ? body.answer.trim().toLowerCase()
      : undefined;
  if (!isConsentAnswer(answer)) {
    send(400, {
      recorded: false,
      error: 'Body must carry answer: yes or no.',
    });
    return;
  }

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

  const submitUrl = env.ALP_SINK_URL;
  const secret = env.ALP_SINK_SECRET;
  const url = submitUrl ? sinkRouteUrl(submitUrl, '/alp/consent') : null;
  if (!submitUrl || !secret) {
    send(200, notRecorded('consent is not configured on this deployment'));
    return;
  }
  if (!url) {
    console.warn('alp_sink_misconfigured');
    send(200, notRecorded('consent is misconfigured on this deployment'));
    return;
  }

  // The reply is the account's consent after the write: the answer just
  // recorded, or `no` when a yes arrives after a no.
  let consent: unknown;
  try {
    const sinkFetch = opts.sinkFetch ?? fetch;
    const response = await sinkFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ALP-Secret': secret,
      },
      // The resolved account id, never anything from the request body. This
      // endpoint serves set_ai_feedback_consent, so the answer arrived
      // through the user's agent.
      body: JSON.stringify({
        identity: verdict.accountId,
        answer,
        source: 'agent',
      }),
      signal: AbortSignal.timeout(SINK_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn('alp_consent_sink_error', { status: response.status });
      send(200, notRecorded('the store did not accept the answer'));
      return;
    }
    const sinkBody = (await response.json().catch(() => null)) as {
      ok?: boolean;
      consent?: unknown;
    } | null;
    consent = sinkBody?.ok === true ? sinkBody.consent : undefined;
  } catch {
    console.warn('alp_consent_sink_unreachable');
    send(200, notRecorded('the store is unreachable right now'));
    return;
  }
  if (consent !== 'no' && consent !== answer) {
    console.warn('alp_consent_sink_unrecognized');
    send(200, notRecorded('the store did not confirm the answer'));
    return;
  }
  // The answers only: never the identity, as with every other ALP log line.
  console.log('alp_consent', JSON.stringify({ answer, consent }));
  send(200, { recorded: true, consent });
}
