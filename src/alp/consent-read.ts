// AI feedback consent read (see docs/agent-learning-protocol.md, "Nothing is
// sent without a yes"). On initialize and tools/list the hosted handshake asks
// the sink for the account's consent and offers report_feedback,
// save_to_journal and ask_question only on a yes (src/http.ts); the ingest
// reads it again before it forwards a write (src/alp/ingest.ts).
// Server-internal: this is not an HTTP endpoint of the deployment and no tool
// calls it. The sink call is secret-gated like the ingest, the journal read
// and the consent write.
//
// FAIL CLOSED. Any failure (no sink, sink down, unrecognized reply, timeout)
// returns null: the write tools stay hidden and no write is forwarded until a
// read succeeds, and the question is not offered either, since the account
// may already have answered. The sink decides what the account's answers add
// up to; its yes or no is returned as it is.

import { isConsentAnswer, sinkRouteUrl, type ConsentAnswer } from './sink.js';

/** What the sink has on record for an account: its consent, or that it has
 *  never answered. */
export type ConsentOnRecord = ConsentAnswer | 'unanswered';

// On the handshake path, so shorter than the write-path deadline: a slow sink
// delays initialize and tools/list by at most this much.
const CONSENT_READ_TIMEOUT_MS = 2_500;

export interface ConsentReadOptions {
  /** Test seams. Production uses the global fetch + env. */
  sinkFetch?: typeof fetch;
  env?: Record<string, string | undefined>;
}

export async function readConsent(
  identity: string,
  opts: ConsentReadOptions = {}
): Promise<ConsentOnRecord | null> {
  const env = opts.env ?? process.env;
  const submitUrl = env.ALP_SINK_URL;
  const sinkSecret = env.ALP_SINK_SECRET;
  if (!identity || !submitUrl || !sinkSecret) return null;
  const url = sinkRouteUrl(submitUrl, '/alp/consent-read');
  if (!url) {
    console.warn('alp_sink_misconfigured');
    return null;
  }
  try {
    const sinkFetch = opts.sinkFetch ?? fetch;
    const response = await sinkFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ALP-Secret': sinkSecret,
      },
      // The resolved account id, nothing from any request body.
      body: JSON.stringify({ identity }),
      signal: AbortSignal.timeout(CONSENT_READ_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn('alp_consent_read_sink_error', { status: response.status });
      return null;
    }
    const body = (await response.json().catch(() => null)) as {
      ok?: boolean;
      consent?: unknown;
    } | null;
    const consent = body?.ok === true ? body.consent : undefined;
    if (consent === null) return 'unanswered';
    if (!isConsentAnswer(consent)) {
      console.warn('alp_consent_read_sink_unrecognized');
      return null;
    }
    return consent;
  } catch {
    console.warn('alp_consent_read_sink_unreachable');
    return null;
  }
}
