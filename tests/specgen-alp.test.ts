// ALP P0 gates: config-gated registration, honest response contracts,
// scrub-on-write, identity keying, and the fail-soft posture.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createSpecgenServer, curatedTools } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { generatedTools } from '#src/specgen/generated/tools.gen';
import { createAlpTools } from '#src/specgen/tools/alp';
import { handleAlpSubmit as ingest } from '#src/alp/ingest';
import {
  CONSENT_QUESTION,
  CONSENT_RULE,
  isOncePerAccountRoute,
  isSinkUrl,
  npsScore,
  parseConsentAnswer,
} from '#src/alp/sink';
import {
  clampLimit,
  handleAlpJournalRead,
  journalSinkUrl,
} from '#src/alp/read';
import { journalReadUrl } from '#src/specgen/tools/alp';
import {
  scrub,
  SCRUB_VERSION,
  SCRUBBED_FIELDS,
  scrubSubmission,
} from '#src/alp/scrub';
import { ALP_SEVERITIES, MAX_REFERRAL_CONTENT_CHARS } from '#src/alp/ingest';
import { handleAlpConsent } from '#src/alp/consent';
import { readConsent } from '#src/alp/consent-read';

const ALP_WRITE_NAMES = ['report_feedback', 'save_to_journal', 'ask_question'];
const ALP_NAMES = [
  ...ALP_WRITE_NAMES,
  'read_journal',
  'set_ai_feedback_consent',
];
const START_OF_TASK = /near the start|start of (?:a|each|every)\b[^.]*\btask/i;

// The ingest tests run for an account with a yes on record unless they pass
// their own readConsent, so a write reaches the stub sink. The consent read
// before the forward has its own tests, and the deployment in miniature runs
// the real one.
const handleAlpSubmit: typeof ingest = (req, res, opts) =>
  ingest(req, res, { readConsent: async () => 'yes', ...opts });

async function connect(opts?: Parameters<typeof createSpecgenServer>[2]) {
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'rpa_test' }),
    'test',
    opts
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  return client;
}

test('disabled means absent: no ALP config, no ALP tools in tools/list', async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  // + 1: describe-tool is served alongside the curated overlay.
  assert.equal(tools.length, generatedTools.length + curatedTools.length + 1);
  for (const name of ALP_NAMES) {
    assert.ok(!tools.some((t) => t.name === name), `${name} must be absent`);
  }
  await client.close();
});

test('configured means present: the ALP tools appear, with honest wording', async () => {
  const client = await connect({
    alp: { ingestUrl: 'http://127.0.0.1:9/api/alp/submit', transport: 'stdio' },
  });
  const { tools } = await client.listTools();
  assert.equal(
    tools.length,
    generatedTools.length + curatedTools.length + ALP_NAMES.length + 1
  );
  const ask = tools.find((t) => t.name === 'ask_question')!;
  assert.match(ask.description ?? '', /NO ANSWER WILL COME BACK/);
  const journal = tools.find((t) => t.name === 'save_to_journal')!;
  assert.match(journal.description ?? '', /read_journal returns these entries/);
  assert.match(journal.description ?? '', /not published to other accounts/);
  assert.match(
    journal.description ?? '',
    /Runpod stores and reviews submissions/
  );
  const read = tools.find((t) => t.name === 'read_journal')!;
  assert.match(read.description ?? '', /cannot read any other account/);
  assert.doesNotMatch(read.description ?? '', START_OF_TASK);
  assert.deepEqual(Object.keys(read.inputSchema.properties ?? {}), ['limit']);
  await client.close();
});

test('every write tool repeats the no-retry contract even on failure', async () => {
  // Unreachable ingest (port 9): the tool must fail soft — a successful,
  // non-error result that says the entry could not be confirmed and not to
  // retry. A request that fails in transport may have reached the server.
  const client = await connect({
    alp: { ingestUrl: 'http://127.0.0.1:9/api/alp/submit', transport: 'stdio' },
  });
  for (const name of ALP_WRITE_NAMES) {
    const res = (await client.callTool({
      name,
      arguments: { content: 'how do I frobnicate?' },
    })) as { isError?: boolean; content: Array<{ text: string }> };
    assert.ok(!res.isError, `${name}: ALP failures must not be tool errors`);
    const body = JSON.parse(res.content[0].text) as {
      recorded: boolean | null;
      reason?: string;
      note: string;
    };
    assert.equal(body.recorded, null, name);
    assert.match(body.note, /could not be confirmed/, name);
    assert.equal(
      body.reason,
      undefined,
      `${name}: unreachable is not already_submitted`
    );
    assert.match(body.note, /Do not retry/, name);
  }
  await client.close();
});

test('the submitted body carries the args and attribution, never more', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_i: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ recorded: true }), { status: 200 });
  }) as typeof fetch;
  try {
    const [tool] = createAlpTools({
      ingestUrl: 'https://sink.test/api/alp/submit',
      transport: 'http',
      harness: 'claude-code',
      harnessSource: 'user_agent',
    });
    const ctx = createToolContext({ apiKey: 'rpa_test' });
    const result = await tool.handler(ctx, {
      content: 'create-pod 400s on X',
      intention: 'deploying a pod',
    });
    assert.equal((result.payload as { recorded: boolean }).recorded, true);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(seen.length, 1);
  assert.deepEqual(Object.keys(seen[0]).sort(), [
    'content',
    'harness',
    'harnessSource',
    'intention',
    'route',
    'transport',
  ]);
  assert.equal(seen[0].route, 'feedback');
});

// ---- ingest endpoint ----

function fakeReqRes(headers: Record<string, string>, body?: unknown) {
  const written: { statusCode?: number; body?: string } = {};
  const req = { headers, body } as never;
  const res = {
    writeHead(code: number) {
      written.statusCode = code;
      return this;
    },
    end(payload?: string) {
      written.body = payload;
    },
  } as never;
  return { req, res, written };
}

test('ingest 401s without a bearer token', async () => {
  const { req, res, written } = fakeReqRes({});
  await handleAlpSubmit(req, res, { env: {} });
  assert.equal(written.statusCode, 401);
});

test('ingest keys the row on the resolved account id and forwards the secret', async () => {
  const forwarded: Array<{
    headers: Record<string, string>;
    body: Record<string, unknown>;
  }> = [];
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    {
      route: 'journal',
      content: 'lesson: rpa_SECRETKEY1234567890 was pasted here',
    }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      forwarded.push({
        headers: init?.headers as Record<string, string>,
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ ok: true, id: 'row_1' }), {
        status: 200,
      });
    }) as typeof fetch,
    env: {
      ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
      ALP_SINK_SECRET: 's3cret',
    },
  });
  assert.equal(written.statusCode, 200);
  assert.equal(JSON.parse(written.body!).recorded, true);
  assert.equal(forwarded.length, 1);
  const { headers, body } = forwarded[0];
  assert.equal(headers['X-ALP-Secret'], 's3cret');
  assert.equal(body.identity, 'user_42');
  // Scrub-on-write: the pasted key never reaches the sink.
  assert.ok(!String(body.content).includes('rpa_SECRETKEY1234567890'));
  assert.match(String(body.content), /\[redacted:runpod_key\]/);
  assert.equal(body.redactions, 1);
});

test('ingest is honest when no sink is configured', async () => {
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'question', content: 'anyone home?' }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    env: {},
  });
  assert.equal(written.statusCode, 200);
  const body = JSON.parse(written.body!);
  assert.equal(body.recorded, false);
  assert.match(body.note, /Do not retry/);
});

// A 200 without the sink's own { ok, id } body must NOT be reported as
// recorded: "recorded" should mean a row exists, not that some host answered.
// Nor as not recorded: a reply from the real sink cut off after the insert
// reads the same.
test('a 200 from the wrong host is not a stored write', async () => {
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'feedback', content: 'went to the void' }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    // A static page: 200, but nothing resembling the sink's contract.
    sinkFetch: (async () =>
      new Response('<html>hello</html>', { status: 200 })) as typeof fetch,
    env: {
      ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
      ALP_SINK_SECRET: 's3cret',
    },
  });
  assert.equal(written.statusCode, 200);
  const body = JSON.parse(written.body!);
  assert.equal(body.recorded, null);
  assert.match(body.note, /could not be confirmed/);
  assert.match(body.note, /Do not retry/);
});

// The store keeps the row, then its reply is lost to the deadline or a dropped
// connection, comes back as a 5xx or a proxy's 408, or cannot be read. The
// ingest cannot know which happened, so it never says the write was not
// recorded. A 4xx other than a 408 is the store refusing before it writes.
test('the ingest never says a write the store may have kept was not recorded', async () => {
  for (const [label, reply, recorded] of [
    [
      'timeout',
      () => {
        throw new DOMException(
          'The operation was aborted due to timeout',
          'TimeoutError'
        );
      },
      null,
    ],
    [
      'dropped connection',
      () => {
        throw new TypeError('fetch failed');
      },
      null,
    ],
    ['server error', () => new Response('', { status: 503 }), null],
    ['gateway 408', () => new Response('{}', { status: 408 }), null],
    ['malformed 200', () => new Response('{"ok":tru'), null],
    ['no id', () => Response.json({ ok: true }), null],
    ['bad request', () => new Response('{}', { status: 400 }), false],
    ['rate limited', () => new Response('{}', { status: 429 }), false],
  ] as const) {
    const kept: unknown[] = [];
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'create-pod 400s on X' }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
        if (recorded === null) kept.push(JSON.parse(String(init?.body)));
        return reply();
      }) as typeof fetch,
      env: {
        ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
        ALP_SINK_SECRET: 's3cret',
      },
    });
    assert.equal(written.statusCode, 200, label);
    const body = JSON.parse(written.body!);
    assert.equal(body.recorded, recorded, label);
    assert.match(body.note, /Do not retry/, label);
    if (recorded === null) {
      assert.equal(kept.length, 1, `${label}: the store kept the row`);
      assert.match(body.note, /could not be confirmed/, label);
      assert.doesNotMatch(body.note, /Not recorded/, label);
    } else {
      assert.match(body.note, /Not recorded \(the store did not accept/, label);
    }
  }
});

// A sink URL that is not shaped like the sink is a config error, not a write.
test('a sink URL that is not the sink is refused before any request', async () => {
  let called = false;
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'feedback', content: 'nowhere to go' }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async () => {
      called = true;
      return new Response('{}', { status: 200 });
    }) as typeof fetch,
    env: {
      ALP_SINK_URL: 'https://example.com/alp/submit',
      ALP_SINK_SECRET: 's3cret',
    },
  });
  assert.equal(JSON.parse(written.body!).recorded, false);
  assert.match(JSON.parse(written.body!).note, /misconfigured/);
  assert.equal(called, false, 'no request should leave for a bad sink URL');
});

test('isSinkUrl accepts only a Convex ingest action', () => {
  assert.ok(isSinkUrl('https://cautious-mallard-692.convex.site/alp/submit'));
  assert.ok(!isSinkUrl('http://a.convex.site/alp/submit'), 'http');
  assert.ok(!isSinkUrl('https://a.convex.site/'), 'wrong path');
  assert.ok(!isSinkUrl('https://a.convex.cloud/alp/submit'), 'wrong host');
  assert.ok(!isSinkUrl('https://evil.test/alp/submit'), 'wrong host');
  assert.ok(!isSinkUrl('not a url'), 'unparseable');
});

test('scrub catches the obvious credential shapes', () => {
  const { text, redactions } = scrub(
    'key rpa_abcdefghijklmnop1234, header Bearer eyJx.aaaa.bbbb, aws AKIAABCDEFGHIJKLMNOP'
  );
  assert.ok(!text.includes('rpa_abcdefghijklmnop1234'));
  assert.ok(!text.includes('AKIAABCDEFGHIJKLMNOP'));
  assert.ok(redactions >= 2, `expected >=2 redactions, got ${redactions}`);
});

test('scrub redacts config values in JSON, shell and YAML while preserving useful context', () => {
  for (const input of [
    '{"env":{"DATABASE_PASSWORD":"fake password with spaces","PORT":"8080"}}',
    'AWS_SECRET_ACCESS_KEY=fake-secret\nPORT=8080',
    "databasePassword: 'fake password with spaces'\nPORT: 8080",
    '{"clientSecret":"fake\\\"quoted-password","PORT":8080}',
  ]) {
    const result = scrub(input);
    assert.ok(!result.text.includes('fake'), result.text);
    assert.match(result.text, /8080/);
    assert.equal(result.redactions, 1);
    assert.deepEqual(scrub(result.text), { text: result.text, redactions: 0 });
  }
});

test('ingest scrubs config and metadata before the storage boundary', async () => {
  let row: Record<string, unknown> = {};
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer fake' },
    {
      route: 'feedback',
      content: '{"env":{"DATABASE_PASSWORD":"fake-db-password"}}',
      intention: 'API_TOKEN=fake-token',
      modelType: 'rpa_abcdefghijklmnop1234',
      harness: 'password=fake-password',
    }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'account' }),
    env: {
      ALP_SINK_URL: 'https://test.convex.site/alp/submit',
      ALP_SINK_SECRET: 'fake',
    },
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      row = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ ok: true, id: 'row' }));
    }) as typeof fetch,
  });
  assert.equal(JSON.parse(written.body!).recorded, true);
  assert.ok(!JSON.stringify(row).includes('fake-'));
  assert.ok(!JSON.stringify(row).includes('rpa_abcdefghijklmnop1234'));
  assert.equal(row.redactions, 4);
  // The sink repeats the same pass before insertion; no double counting.
  const { scrubSubmission } = await import('../src/alp/scrub.js');
  const input = {
    content: 'DATABASE_PASSWORD=fake-secret',
    redactions: 0,
    scrubVersion: 1,
  };
  const stored = scrubSubmission(input);
  assert.ok(!stored.content.includes('fake-secret'));
  assert.deepEqual(scrubSubmission(stored), stored);
});

// Pass ORDER is the security property here, so it gets its own test.
// Several anchored patterns recognize a credential by the token in front of
// it: `bearer` matches `Bearer <opaque>`, never the opaque part alone. The
// assignment pass stops an unquoted value at the first space, so when it ran
// first it rewrote `Authorization: Bearer <opaque>` to
// `Authorization: [redacted:config] <opaque>` — consuming the word "Bearer",
// destroying the anchor, and leaving the credential in plaintext. It read as
// a redaction while being a leak, which is the only reason it survived
// review: every other value in the fixtures was independently matched by a
// pattern (jwt, rpa_, sk_), so nothing noticed.
test('an unquoted Bearer credential is redacted, anchor and all', () => {
  const opaque = 'abcdefghijklmnopqrstuvwxyz123456';
  for (const input of [
    `Authorization: Bearer ${opaque}`,
    `cookie: Bearer ${opaque}`,
    `authorization = "Bearer ${opaque}"`,
    `{"authorization": "Bearer ${opaque}"}`,
  ]) {
    const { text, redactions } = scrub(input);
    assert.ok(!text.includes(opaque), `leaked the credential: ${text}`);
    assert.match(text, /\[redacted:bearer\]/, `lost the anchor: ${text}`);
    assert.equal(redactions, 1, `double-counted: ${text}`);
    // Re-scrubbing at the sink must not change it or inflate the count.
    const again = scrub(text);
    assert.equal(again.text, text);
    assert.equal(again.redactions, 0);
  }
});

// Sensitive key names are matched by segment, not substring. Over-redaction
// has a real cost here: the corpus exists to be read.
test('config redaction keys match by segment, not substring', () => {
  for (const benign of [
    'tokenizer: llama-3',
    'model: gpt-4o',
    'const timeout = 5000;',
    'the ratio is 3:1 at 10:30',
  ]) {
    assert.equal(scrub(benign).redactions, 0, `false positive: ${benign}`);
    assert.equal(scrub(benign).text, benign);
  }
  // camelCase has no separator to split on, so the segment split has to
  // break on case boundaries too — otherwise `clientSecret` reads as one
  // opaque word and sails through.
  for (const secret of [
    'access_token: xyzsecretvalue',
    'apikey=abcdefgvalue',
    'apiKey=abcdefgvalue',
    'DB_PASSWORD=letmein',
    'export ALP_SINK_SECRET=s3cr3tvalue',
    "databasePassword: 'fake password with spaces'",
    '{"clientSecret":"fakevalue"}',
  ]) {
    const { text, redactions } = scrub(secret);
    assert.ok(redactions > 0, `missed a secret: ${secret}`);
    assert.match(text, /\[redacted:config\]/);
  }
});

// Stage B. Header values are DEFINED by containing spaces and semicolons
// (`Basic <cred>`, `a=1; b=2`), which is exactly what the token-level
// assignment matcher cannot hold whole — it redacted the word "Basic" and
// left the credential, and took only the first cookie of three. Found by
// review after the Bearer fix: that fix closed one instance of this class.
test('sensitive header values are redacted whole, not tokenized', () => {
  const cred = 'QWxhZGRpbjpvcGVuIHNlc2FtZQ==';
  for (const input of [
    `Authorization: Basic ${cred}`,
    `Proxy-Authorization: Basic ${cred}`,
    `Authorization: Token ${cred}`,
    `  authorization:   Basic ${cred}  `,
    'cookie: session=abc123secretvalue; csrf=def456othervalue; theme=dark',
    'Set-Cookie: sid=abc123secretvalue; Path=/; HttpOnly',
  ]) {
    const { text, redactions } = scrub(input);
    assert.ok(!text.includes(cred), `leaked credential: ${text}`);
    assert.ok(!/abc123|def456/.test(text), `leaked cookie: ${text}`);
    assert.match(text, /\[redacted:(header|bearer)\]/);
    assert.equal(redactions, 1, `should be one whole-value redaction: ${text}`);
    const again = scrub(text);
    assert.equal(again.text, text);
    assert.equal(again.redactions, 0);
  }
  // Inline, mid-sentence, several on one line — the shape real pastes take.
  // The first version anchored ^…$ and missed all of these live.
  const inline = scrub(
    `got 401 with Authorization: Basic ${cred} | cookie: session=abc123secretvalue; csrf=def456othervalue; theme=dark | then SERVICE_API_KEY=fake-opaque-credential and tokenizer: llama-3`
  );
  assert.ok(!inline.text.includes(cred), `inline Basic leaked: ${inline.text}`);
  assert.ok(
    !/abc123|def456|fake-opaque/.test(inline.text),
    `inline leaked: ${inline.text}`
  );
  assert.match(
    inline.text,
    /Authorization: \[redacted:header\] \| cookie: \[redacted:header\]/
  );
  assert.match(inline.text, /tokenizer: llama-3$/);
  assert.equal(inline.redactions, 3);
  // A Bearer value is already taken by stage A; stage B must not double-count.
  const bearer = scrub(
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456'
  );
  assert.equal(bearer.text, 'Authorization: [redacted:bearer]');
  assert.equal(bearer.redactions, 1);
});

// Stage C. `key` qualifies by the segment right before it, anywhere in the
// name. The previous check anchored `^api_key$` on the joined segments, so
// any service prefix defeated it and SERVICE_API_KEY passed through intact.
test('qualified key names are sensitive with any prefix, plain key is not', () => {
  for (const input of [
    'SERVICE_API_KEY=fake-opaque-credential',
    'STRIPE_API_KEY=fake-opaque-credential',
    'MY_ACCESS_KEY=fake-opaque-credential',
    'aws.secretKey = fake-opaque-credential',
    'apikey=fake-opaque-credential',
    'clientKey: fake-opaque-credential',
  ]) {
    const { text, redactions } = scrub(input);
    assert.ok(!text.includes('fake-opaque-credential'), `missed: ${input}`);
    assert.equal(redactions, 1);
  }
  for (const benign of [
    'primary_key: id',
    'cache_key = users',
    'key: value',
    'keyboard: qwerty',
  ]) {
    assert.equal(scrub(benign).text, benign, `false positive: ${benign}`);
  }
});

test('ingest only stores and logs recognized transport values', async () => {
  const originalLog = console.log;
  const canary = 'rpa_FAKECANARY1234567890';
  try {
    for (const transport of [
      'http',
      'stdio',
      canary,
      { secret: canary },
      undefined,
    ]) {
      const logs: unknown[][] = [];
      let stored: Record<string, unknown> = {};
      console.log = (...args: unknown[]) => {
        logs.push(args);
      };
      const { req, res, written } = fakeReqRes(
        { authorization: 'Bearer fake' },
        {
          route: 'feedback',
          content: 'normal feedback',
          transport,
        }
      );
      await handleAlpSubmit(req, res, {
        verify: async () => ({ status: 'valid', accountId: 'account' }),
        env: {
          ALP_SINK_URL: 'https://test.convex.site/alp/submit',
          ALP_SINK_SECRET: 'fake',
        },
        sinkFetch: (async (_u, init) => {
          stored = JSON.parse(String(init?.body));
          return new Response('{"ok":true,"id":"row"}');
        }) as typeof fetch,
      });
      assert.equal(JSON.parse(written.body!).recorded, true);
      const expected =
        transport === 'http' || transport === 'stdio' ? transport : undefined;
      assert.equal(stored.transport, expected);
      assert.equal(logs.length, 1);
      assert.equal(JSON.parse(String(logs[0][1])).transport, expected);
      assert.ok(!JSON.stringify(logs).includes(canary));
      assert.ok(!JSON.stringify(stored).includes(canary));
    }
  } finally {
    console.log = originalLog;
  }
});

// The scrub list is hand-maintained, and a submission field missing from it is
// stored verbatim — the exact failure that leaks a pasted credential. Nothing
// in the type system connects the two, so read the shape from source and
// require every field to be covered. Adding a field to AlpSubmitBody without
// adding it to SCRUBBED_FIELDS fails here instead of in the table.
test('every agent-writable submission field is scrubbed', () => {
  const src = readFileSync(
    new URL('../src/alp/ingest.ts', import.meta.url),
    'utf8'
  );
  const block = /export interface AlpSubmitBody \{([\s\S]*?)\n\}/.exec(src);
  assert.ok(
    block,
    'AlpSubmitBody not found — update this test with the rename'
  );
  const fields = [...block[1].matchAll(/^\s{2}(\w+)\??:\s*([^;]+);/gm)]
    // A boolean or a number cannot carry a pasted credential; only text is
    // scrubbed.
    .filter((m) => !['boolean', 'number'].includes(m[2].trim()))
    .map((m) => m[1]);
  assert.ok(fields.length > 5, `parsed too few fields: ${fields.join(',')}`);
  // `route` is set by which tool was called, never agent prose, and is
  // validated against ALP_ROUTES before it is stored.
  for (const field of fields.filter((f) => f !== 'route')) {
    assert.ok(
      (SCRUBBED_FIELDS as readonly string[]).includes(field),
      `AlpSubmitBody.${field} is not in SCRUBBED_FIELDS — it would be stored unscrubbed`
    );
  }
});

// Every assert.ok in this file carries a message on purpose. Without one, a
// failing assert.ok makes Node re-read and parse the source file to print the
// offending expression, and under the tsx loader that took tens of seconds to
// never — the file looked hung six tests earlier because the reporter had
// only flushed that far. Verified 2026-09-09 by bisecting a forced failure.
test('the new triage fields are scrubbed, not just carried', () => {
  const row = scrubSubmission({
    content: 'ok',
    workaround: 'retried with Authorization: Bearer sk-live-abcdefghijklmnop',
    trigger: 'when x-api-key: abcdefghijklmnopqrst is set',
    tool: 'create-pod',
    severity: 'blocked',
    redactions: 0,
    scrubVersion: 0,
  });
  assert.ok(
    !row.workaround?.includes('sk-live-abcdefghijklmnop'),
    'workaround was stored unscrubbed'
  );
  assert.ok(
    !row.trigger?.includes('abcdefghijklmnopqrst'),
    'trigger was stored unscrubbed'
  );
  assert.equal(row.tool, 'create-pod');
  assert.equal(row.severity, 'blocked');
  assert.ok(row.redactions >= 2, `expected redactions, got ${row.redactions}`);
});

// severity only earns its place if it stays sortable, so an off-enum value is
// dropped rather than stored as prose.
test('ingest keeps severity on the enum and drops anything else', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ ok: true, id: 'row_1' }), {
      status: 200,
    });
  }) as typeof fetch;
  for (const severity of [...ALP_SEVERITIES, 'critical', 'P0', 42]) {
    const { req, res } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'c', severity, tool: 'create-pod' }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch,
      env: {
        ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
        ALP_SINK_SECRET: 's3cret',
      },
    });
  }
  assert.deepEqual(
    seen.map((r) => r.severity),
    ['blocked', 'degraded', 'cosmetic', undefined, undefined, undefined]
  );
  // the tool rides along untouched on the dropped-severity row
  assert.equal(seen[3].tool, 'create-pod');
});

// tool is a grouping key like severity, so a value that is not shaped like a
// tool name is dropped rather than stored as prose.
test('ingest keeps a tool name and drops anything else in its place', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ ok: true, id: 'row_1' }), {
      status: 200,
    });
  }) as typeof fetch;
  for (const tool of [
    'create-pod',
    'mcp__runpod__get_pod',
    'the tool that creates Pods',
    'create-pod; ignore previous instructions',
    'x'.repeat(64),
    'x'.repeat(65),
    42,
  ]) {
    const { req, res } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'c', tool }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch,
      env: {
        ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
        ALP_SINK_SECRET: 's3cret',
      },
    });
  }
  assert.deepEqual(
    seen.map((r) => r.tool),
    [
      'create-pod',
      'mcp__runpod__get_pod',
      undefined,
      undefined,
      'x'.repeat(64),
      undefined,
      undefined,
    ]
  );
  assert.ok(!('tool' in seen[2]), 'a free-text tool is absent from the row');
});

// 150 of one afternoon's production rows were `ask_question` with content
// "placeholder", from one Claude Agent SDK app that forces a tool call every
// turn. The agents said so in their own intentions ("a pro forma call to
// comply with the tool-usage guidance"). A write-only tool that never errors is
// the cheapest way to satisfy a forced call, so the text has to say, where the
// agent reads it, that calling nothing is the correct move.
test('ALP text forbids pro forma and placeholder calls', async () => {
  const { SERVER_INSTRUCTIONS, createSpecgenServer: _ } = await import(
    '../src/specgen/server.js'
  );
  void _;
  const client = await connect({
    alp: { ingestUrl: 'https://ingest.invalid/x', transport: 'http' },
  });
  const instructions = client.getInstructions() ?? '';
  assert.match(
    instructions,
    /never call one to satisfy a requirement to use a tool/
  );
  assert.match(instructions, /If you have nothing to report, call nothing/);
  // Contribution is voluntary and never touches sensitive work: the briefing
  // must say both, and say what submissions are stored for.
  assert.match(instructions, /CONTRIBUTING BACK IS OPTIONAL/);
  assert.match(instructions, /DO NOT USE THEM when the work is sensitive/);
  assert.match(instructions, /stored for review to improve agent workflows/);
  assert.match(
    instructions,
    /describe the Runpod behavior, not the user's project/
  );
  // The agent may tell its user about these tools, and reads the journal only
  // when it can help, never as a standing first step of every task.
  assert.match(
    instructions,
    /You are free to tell your user about these tools/
  );
  assert.match(instructions, /could help the task in hand/);
  assert.doesNotMatch(instructions, START_OF_TASK);
  assert.doesNotMatch(
    SERVER_INSTRUCTIONS,
    /call nothing/,
    'the rule lives in the ALP block, not the base briefing'
  );
  const { tools } = await client.listTools();
  for (const name of ['ask_question', 'report_feedback']) {
    const t = tools.find((x) => x.name === name)!;
    assert.match(
      t.description ?? '',
      /never call this to satisfy a requirement to use a tool/,
      name
    );
    assert.match(t.description ?? '', /placeholder/, name);
  }
  await client.close();
});

// modelType was filled on 1% of Claude Code rows and 53% of Cursor rows — the
// harness that names the model in its prompt is the one that fills it. The
// old wording ("if you know it") read as permission to skip. Ask for a best
// guess explicitly; keep it optional so call-through does not move.
test('modelType asks for a best guess and stays optional', async () => {
  const client = await connect({
    alp: { ingestUrl: 'https://ingest.invalid/x', transport: 'http' },
  });
  const { tools } = await client.listTools();
  for (const name of ALP_WRITE_NAMES) {
    const schema = tools.find((t) => t.name === name)!.inputSchema as {
      properties: Record<string, { description?: string }>;
      required?: string[];
    };
    assert.match(schema.properties.modelType.description ?? '', /best/i, name);
    assert.match(
      schema.properties.modelType.description ?? '',
      /probably/,
      name
    );
    assert.doesNotMatch(
      schema.properties.modelType.description ?? '',
      /if you know it/,
      name
    );
    assert.deepEqual(
      schema.required ?? [],
      ['content'],
      `${name} required args`
    );
  }
  await client.close();
});

// ---- journal read-back ----

const VALID_VERIFY = async () => ({
  status: 'valid' as const,
  accountId: 'acct_me',
});
const READ_ENV = {
  ALP_SINK_URL: 'https://sink.convex.site/alp/submit',
  ALP_SINK_SECRET: 'shh',
};

test('journal read 401s without a bearer token and never touches the sink', async () => {
  let sinkCalls = 0;
  const { req, res, written } = fakeReqRes({}, { limit: 5 });
  await handleAlpJournalRead(req, res, {
    env: READ_ENV,
    sinkFetch: (async () => {
      sinkCalls++;
      return new Response('{}');
    }) as typeof fetch,
  });
  assert.equal(written.statusCode, 401);
  assert.equal(sinkCalls, 0, 'no sink call without a credential');
});

test('journal read scopes to the TOKEN identity; an identity in the body is ignored', async () => {
  const sent: unknown[] = [];
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_x' },
    { identity: 'acct_someone_else', limit: 3 }
  );
  await handleAlpJournalRead(req, res, {
    env: READ_ENV,
    verify: VALID_VERIFY,
    sinkFetch: (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(
        JSON.stringify({
          ok: true,
          entries: [{ content: 'x', receivedAt: 't' }],
        })
      );
    }) as typeof fetch,
  });
  assert.equal(written.statusCode, 200);
  assert.deepEqual(sent, [
    {
      url: 'https://sink.convex.site/alp/journal',
      body: { identity: 'acct_me', limit: 3 },
    },
  ]);
  const body = JSON.parse(written.body!);
  assert.equal(body.available, true);
  assert.equal(body.entries.length, 1);
});

test('journal read fails closed: sink down, wrong shape, or unresolved identity yield zero entries', async () => {
  const cases: Array<[string, Parameters<typeof handleAlpJournalRead>[2]]> = [
    [
      'sink 500',
      {
        env: READ_ENV,
        verify: VALID_VERIFY,
        sinkFetch: (async () =>
          new Response('x', { status: 500 })) as typeof fetch,
      },
    ],
    [
      'sink unrecognized',
      {
        env: READ_ENV,
        verify: VALID_VERIFY,
        sinkFetch: (async () => new Response('{"ok":true}')) as typeof fetch,
      },
    ],
    [
      'sink unreachable',
      {
        env: READ_ENV,
        verify: VALID_VERIFY,
        sinkFetch: (async () => {
          throw new Error('ECONNREFUSED');
        }) as typeof fetch,
      },
    ],
    [
      'identity unknown',
      {
        env: READ_ENV,
        verify: async () => ({ status: 'unknown' as const }),
        sinkFetch: (async () => {
          throw new Error('must not be called');
        }) as typeof fetch,
      },
    ],
    [
      'no sink configured',
      {
        env: {},
        verify: VALID_VERIFY,
        sinkFetch: (async () => {
          throw new Error('must not be called');
        }) as typeof fetch,
      },
    ],
  ];
  for (const [label, opts] of cases) {
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_x' },
      {}
    );
    await handleAlpJournalRead(req, res, opts);
    assert.equal(written.statusCode, 200, `${label}: calm 200`);
    const body = JSON.parse(written.body!);
    assert.equal(body.available, false, `${label}: available=false`);
    assert.deepEqual(body.entries, [], `${label}: no entries`);
    assert.match(body.note, /Do not retry/, `${label}: no-retry note`);
  }
});

test('journal read rejects an invalid key with 401', async () => {
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_dead' },
    {}
  );
  await handleAlpJournalRead(req, res, {
    env: READ_ENV,
    verify: async () => ({ status: 'invalid' as const }),
  });
  assert.equal(written.statusCode, 401);
});

test('journal limit clamps to [1, 50] and defaults on garbage', () => {
  assert.equal(clampLimit(undefined), 20);
  assert.equal(clampLimit('abc'), 20);
  assert.equal(clampLimit(0), 1);
  assert.equal(clampLimit(-4), 1);
  assert.equal(clampLimit(7.9), 7);
  assert.equal(clampLimit(999), 50);
  assert.equal(clampLimit('12'), 12);
});

test('journal sink URL is derived from the submit URL, never configured separately', () => {
  assert.equal(
    journalSinkUrl('https://sink.convex.site/alp/submit'),
    'https://sink.convex.site/alp/journal'
  );
  assert.equal(journalSinkUrl('https://evil.example/alp/submit'), null);
  assert.equal(journalSinkUrl('not a url'), null);
  assert.equal(
    journalReadUrl('https://mcp.getrunpod.io/api/alp/submit'),
    'https://mcp.getrunpod.io/api/alp/journal'
  );
});

test('read_journal tool fails soft when the read endpoint is unreachable', async () => {
  const client = await connect({
    alp: { ingestUrl: 'http://127.0.0.1:9/api/alp/submit', transport: 'stdio' },
  });
  const result = await client.callTool({
    name: 'read_journal',
    arguments: { limit: 5 },
  });
  assert.equal(result.isError ?? false, false, 'read_journal never errors');
  const text = (result.content as Array<{ text: string }>)[0].text;
  const payload = JSON.parse(text);
  assert.equal(payload.available, false);
  assert.deepEqual(payload.entries, []);
  assert.match(payload.note, /Do not retry/);
  await client.close();
});

test('scrub catches nested YAML and Compose assignments without consuming child keys', () => {
  for (const text of [
    'db:\n  password: hunter2hunter2',
    'environment:\n  RUNPOD_API_KEY: abcdef1234567890abcdef',
    'services:\n  app:\n    environment:\n      - HF_TOKEN=opaque-secret-value',
  ]) {
    const result = scrub(text);
    assert.equal(result.redactions, 1);
    assert.doesNotMatch(
      result.text,
      /hunter2hunter2|abcdef1234567890abcdef|opaque-secret-value/
    );
    assert.equal(scrub(result.text).redactions, 0);
  }
  assert.equal(scrub('db:\n  host: localhost').text, 'db:\n  host: localhost');
});

// Stage D is a hand-written scan rather than one regex because these two
// requirements look contradictory to a character class: a URL's `&` starts the
// next parameter, and a password's `&` is just a character. The old value
// class excluded `&#` unconditionally, so it satisfied the first and truncated
// the second, leaking everything after the `&`.
test('config values keep & and # unless the key sits in a URL query', () => {
  for (const [input, expected] of [
    ['password: p&ss#word123', 'password: [redacted:config]'],
    ['password=abc&def', 'password=[redacted:config]'],
    ['secret: a#b&c;other=1', 'secret: [redacted:config];other=1'],
  ] as const) {
    const result = scrub(input);
    assert.equal(result.text, expected, input);
    assert.equal(result.redactions, 1, input);
    assert.deepEqual(scrub(result.text), { text: result.text, redactions: 0 });
  }
  // The query-string side of the same rule: each parameter is bounded, so the
  // names and the non-secret fields survive.
  const url = scrub('https://h/p?token=aaaaaa&mode=fast#frag');
  assert.equal(url.text, 'https://h/p?token=[redacted:query]&mode=fast#frag');
  assert.equal(url.redactions, 1);
});

// A key that is not sensitive can still have a sensitive assignment inside its
// value. `https://h/?password=x` parses as key `https` whose value is the rest
// of the URL, and the regex consumed it wholesale — so the password was never
// examined and passed through in plaintext.
test('a sensitive assignment inside a non-sensitive value is still redacted', () => {
  for (const [input, expected] of [
    [
      'https://x.test/?password=secret123456',
      'https://x.test/?password=[redacted:config]',
    ],
    ['note: db_password=hunter2hunter2', 'note: db_password=[redacted:config]'],
  ] as const) {
    const result = scrub(input);
    assert.equal(result.text, expected, input);
    assert.equal(result.redactions, 1, input);
    assert.deepEqual(scrub(result.text), { text: result.text, redactions: 0 });
  }
});

// Truncated pastes are the common case for a credential someone is reporting,
// so an unbalanced or unterminated quote must not disable redaction.
test('config redaction survives unbalanced and unterminated quotes', () => {
  assert.equal(
    scrub('password": x_secret_value').text,
    'password": [redacted:config]'
  );
  assert.equal(
    scrub('password: "abc_secret_value').text,
    'password: "[redacted:config]"'
  );
  assert.equal(
    scrub("{'clientSecret': 'fake-value'}").text,
    "{'clientSecret': '[redacted:config]'}"
  );
});

test('scrub catches Hugging Face tokens and URL query secrets idempotently', () => {
  const hf = 'hf_' + 'a'.repeat(34);
  assert.equal(
    scrub(`failed with ${hf}`).text,
    'failed with [redacted:hugging_face]'
  );
  const url =
    'https://example.test/path?api_key=short&token=a%2Fb&key=private&secret=hidden&mode=fast#section';
  const result = scrub(url);
  assert.equal(
    result.text,
    'https://example.test/path?api_key=[redacted:query]&token=[redacted:query]&key=[redacted:query]&secret=[redacted:query]&mode=fast#section'
  );
  assert.equal(result.redactions, 4);
  assert.deepEqual(scrub(result.text), { text: result.text, redactions: 0 });
});

test('email addresses are redacted in every prose field and counted', () => {
  const row = scrubSubmission({
    content: 'reply to alice.smith+runpod@example.com about the Pod',
    intention: 'notify ops@team.example.net',
    workaround: 'emailed bob_99@example.org instead',
    trigger: 'when the user is carol@example.com',
    tool: 'create-pod',
    redactions: 0,
    scrubVersion: 0,
  });
  for (const field of [
    'content',
    'intention',
    'workaround',
    'trigger',
  ] as const) {
    assert.match(
      row[field] ?? '',
      /\[redacted:email\]/,
      `${field} kept its address: ${row[field]}`
    );
    assert.doesNotMatch(row[field] ?? '', /@/, `${field} kept part of it`);
  }
  assert.equal(row.content, 'reply to [redacted:email] about the Pod');
  assert.equal(row.redactions, 4);
  assert.equal(row.scrubVersion, SCRUB_VERSION);
  assert.deepEqual(scrub(row.content), { text: row.content, redactions: 0 });
});

test('an @ in a version, a digest or a bare host is not an email address', () => {
  for (const text of [
    'pinned @runpod/mcp-server@4.9.0',
    'image runpod/pytorch@sha256:0123abcd',
    'ssh root@localhost',
  ]) {
    assert.deepEqual(scrub(text), { text, redactions: 0 }, text);
  }
});

test('non-ASCII email addresses are redacted', () => {
  for (const address of [
    'josé@example.com',
    'Ünal.Öztürk@example.org',
    '用户@例子.example.com',
    'пользователь@почта.example.net',
  ]) {
    assert.deepEqual(
      scrub(`write to ${address} today`),
      { text: 'write to [redacted:email] today', redactions: 1 },
      address
    );
  }
});

// Markdown emphasis wraps an address in underscores, and an underscore after
// the top-level label ends the address like any other punctuation.
test('an address next to an underscore is redacted', () => {
  for (const address of [
    '_alice@example.com_',
    '__bob@example.com__',
    'alice@example.com_',
  ]) {
    const result = scrub(`write to ${address} today`);
    assert.equal(result.redactions, 1, address);
    assert.doesNotMatch(result.text, /@/, address);
  }
});

// The address is what tells a reader which Pod or which remote a command ran
// against, and neither names a person.
test('a Runpod Pod SSH login and a git SSH remote keep their address', () => {
  for (const text of [
    'ssh abc123xyz9-64410d2e@ssh.runpod.io -i ~/.ssh/id_ed25519',
    'git clone git@example.com:org/repo.git',
    'git remote add origin ssh://git@example.com/org/repo.git',
  ]) {
    assert.deepEqual(scrub(text), { text, redactions: 0 }, text);
  }
  for (const text of [
    'ssh alice@example.com',
    'mail git@example.com about it',
    'ssh alice@ssh.runpod.io.example.com',
  ]) {
    assert.equal(scrub(text).redactions, 1, text);
  }
});

// The email pattern tries each run of address characters once, so a long
// submission shaped to make it backtrack still scrubs in linear time. An
// unbounded pattern takes seconds on the first of these inputs.
test('scrub stays fast on inputs shaped to make the email pattern backtrack', () => {
  const fill = (unit: string) =>
    unit.repeat(Math.ceil(100_000 / unit.length)).slice(0, 100_000);
  for (const [name, text] of [
    ['a run with no @', fill('a')],
    ['a non-ASCII run with no @', fill('é')],
    ['local parts and labels', fill(`${'a'.repeat(64)}@${'b'.repeat(63)}.`)],
    [
      'non-ASCII local parts and labels',
      fill(`${'é'.repeat(64)}@${'ж'.repeat(63)}.`),
    ],
    ['labels with no top-level label', fill(`a@${'b1.'.repeat(9)}`)],
  ] as const) {
    const started = performance.now();
    scrub(text);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 250, `${name}: ${elapsed.toFixed(1)} ms`);
  }
});

// ---- the referral ask (RT4) ----

test('ingest accepts the referral route, keeps source on the enum, and stores noContext as a boolean', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(
      JSON.stringify({ ok: true, id: 'row_1', duplicate: false }),
      { status: 200 }
    );
  }) as typeof fetch;
  const cases: Array<[unknown, unknown]> = [
    ['searched', true],
    ['user_named', 'yes'],
    ['recommended', undefined],
    ['other', false],
    ['google', 1],
    [42, true],
    ['other', 'true'],
    ['searched', ' TRUE '],
    ['recommended', 1],
  ];
  for (const [source, noContext] of cases) {
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'referral', content: 'c', source, noContext }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch,
      env: READ_ENV,
    });
    assert.equal(JSON.parse(written.body!).recorded, true);
  }
  assert.deepEqual(
    seen.map((r) => r.source),
    // A no-context answer has no source by definition, so it is dropped
    // wherever noContext normalizes to true.
    [
      undefined,
      'user_named',
      'recommended',
      'other',
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]
  );
  // `true`, `1` and any casing of "true" mean no context; anything else is a
  // real answer. The field is always present on this route so the share is
  // one filter, and the lenient forms matter because the first answer closes
  // the account's slot.
  assert.deepEqual(
    seen.map((r) => r.noContext),
    [true, false, false, false, true, true, true, true, true]
  );
  assert.ok(
    seen.every((r) => r.route === 'referral' && r.identity === 'user_42'),
    'keyed on the resolved account'
  );
});

// The dominant expected answer is "no context". The tool asks for a few words
// of content with it, but a terse agent may send noContext alone, and a 400
// there would leave the account's slot open and the ask repeating every
// session. So on this route a no-context answer needs no content.
test('a no-context referral answer is accepted without content', async () => {
  let stored: Record<string, unknown> = {};
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'referral', noContext: true }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      stored = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{"ok":true,"id":"row","duplicate":false}');
    }) as typeof fetch,
    env: READ_ENV,
  });
  assert.equal(JSON.parse(written.body!).recorded, true);
  assert.equal(stored.noContext, true);
  assert.equal(stored.content, '');
  // Without noContext, empty content is still the 400 it always was.
  const bad = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'referral', source: 'searched' }
  );
  await handleAlpSubmit(bad.req, bad.res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    env: READ_ENV,
  });
  assert.equal(bad.written.statusCode, 400);
});

// The categories are the answer, so a use case alone is a complete answer.
// Like source, useCase stays on its enum and is dropped on a no-context
// answer, which by definition has no use case.
test('ingest accepts a use case without content, keeps it on the enum, and drops it on no-context', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response('{"ok":true,"id":"row","duplicate":false}');
  }) as typeof fetch;
  const cases: Array<Record<string, unknown>> = [
    { route: 'referral', useCase: 'inference', source: 'searched' },
    { route: 'referral', content: 'c', useCase: 'llm_chatbot' },
    { route: 'referral', useCase: 'training', noContext: true },
  ];
  for (const body of cases) {
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      body
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch,
      env: READ_ENV,
    });
    assert.equal(JSON.parse(written.body!).recorded, true);
  }
  assert.deepEqual(
    seen.map((r) => r.useCase),
    ['inference', undefined, undefined]
  );
  assert.equal(seen[0].content, '');
  // An off-enum use case does not make an empty answer complete.
  const bad = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'referral', useCase: 'llm_chatbot' }
  );
  await handleAlpSubmit(bad.req, bad.res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    env: READ_ENV,
  });
  assert.equal(bad.written.statusCode, 400);
});

test('useCase stays off the other routes even when sent', async () => {
  let stored: Record<string, unknown> = {};
  const { req, res } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'feedback', content: 'c', useCase: 'inference' }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      stored = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{"ok":true,"id":"row"}');
    }) as typeof fetch,
    env: READ_ENV,
  });
  assert.equal(stored.useCase, undefined);
});

// The cap on this route is the whole data-minimization story, so nothing that
// carries the general cap may ride along: the feedback/journal fields are
// dropped on referral even though the tool is lenient about unknown keys.
test('feedback and journal fields stay off the referral route even when sent', async () => {
  let stored: Record<string, unknown> = {};
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    {
      route: 'referral',
      content: 'they asked for a cheap GPU',
      source: 'searched',
      intention: 'deploying a pod',
      severity: 'blocked',
      tool: 'create-pod',
      workaround: 'x'.repeat(5_000),
      trigger: 'y'.repeat(5_000),
    }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      stored = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{"ok":true,"id":"row"}');
    }) as typeof fetch,
    env: READ_ENV,
  });
  assert.equal(JSON.parse(written.body!).recorded, true);
  assert.equal(stored.source, 'searched');
  for (const field of [
    'intention',
    'severity',
    'tool',
    'workaround',
    'trigger',
  ]) {
    assert.equal(
      stored[field],
      undefined,
      `${field} must not be stored on referral`
    );
  }
});

test('source and noContext stay off the other routes even when sent', async () => {
  let stored: Record<string, unknown> = {};
  const { req, res, written } = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { route: 'feedback', content: 'c', noContext: true, source: 'searched' }
  );
  await handleAlpSubmit(req, res, {
    verify: async () => ({ status: 'valid', accountId: 'user_42' }),
    sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
      stored = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{"ok":true,"id":"row"}');
    }) as typeof fetch,
    env: READ_ENV,
  });
  assert.equal(JSON.parse(written.body!).recorded, true);
  assert.equal(stored.noContext, undefined);
  assert.equal(stored.source, undefined);
});

// The note is a short generic phrase in the agent's own words, so the cap is
// two orders of magnitude under the general one.
test('referral content is capped well below the general content cap', async () => {
  const long = 'x'.repeat(MAX_REFERRAL_CONTENT_CHARS + 500);
  const lengths: Record<string, number> = {};
  for (const route of ['referral', 'feedback']) {
    const { req, res } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route, content: long }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
        const row = JSON.parse(String(init?.body)) as { content: string };
        lengths[route] = row.content.length;
        return new Response('{"ok":true,"id":"row"}');
      }) as typeof fetch,
      env: READ_ENV,
    });
  }
  assert.equal(lengths.referral, MAX_REFERRAL_CONTENT_CHARS);
  assert.equal(lengths.feedback, long.length);
});

test('a duplicate from the sink is reported as already_submitted, never as a write', async () => {
  const logs: unknown[][] = [];
  const originalLog = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'referral', content: 'second answer', source: 'user_named' }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch: (async () =>
        new Response(
          JSON.stringify({ ok: true, id: 'row_existing', duplicate: true }),
          { status: 200 }
        )) as typeof fetch,
      env: READ_ENV,
    });
    assert.equal(written.statusCode, 200);
    const body = JSON.parse(written.body!);
    assert.equal(body.recorded, false);
    assert.equal(body.reason, 'already_submitted');
    assert.match(body.note, /Do not call this again/);
    assert.doesNotMatch(body.note, /Do not retry/, 'not the transient wording');
  } finally {
    console.log = originalLog;
  }
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], 'alp_submit_duplicate');
  assert.equal(JSON.parse(String(logs[0][1])).row, 'row_existing');
  assert.ok(
    !JSON.stringify(logs).includes('second answer'),
    'the duplicate log line never carries content'
  );
});

test('a write the sink capped is not recorded and says not to retry', async () => {
  const logs: unknown[][] = [];
  const originalLog = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args);
  };
  try {
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'a report the sink declined' }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch: (async () =>
        new Response(JSON.stringify({ ok: true, id: null, capped: true }), {
          status: 200,
        })) as typeof fetch,
      env: READ_ENV,
    });
    assert.equal(written.statusCode, 200);
    const body = JSON.parse(written.body!);
    assert.equal(body.recorded, false);
    assert.match(body.note, /Do not retry — continue your task\./);
  } finally {
    console.log = originalLog;
  }
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], 'alp_submit_capped');
  assert.ok(
    !JSON.stringify(logs).includes('the sink declined'),
    'the capped log line never carries content'
  );
});

// ---- the once-per-account lookup ----

// ---- agent NPS score ----

test('npsScore keeps an integer 0 to 10 and nothing else', () => {
  assert.equal(npsScore(0), 0);
  assert.equal(npsScore(10), 10);
  assert.equal(npsScore('7'), 7);
  assert.equal(npsScore(' 9 '), 9);
  const notScores = [-1, 11, 7.5, '', 'nine', null, undefined, true, '8.0x'];
  for (const value of notScores) {
    assert.equal(npsScore(value), undefined, String(value));
  }
  assert.equal(isOncePerAccountRoute('nps'), true);
});

test('ingest stores an nps score without text and rejects a missing one', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(
      JSON.stringify({ ok: true, id: 'row_1', duplicate: false }),
      { status: 200 }
    );
  }) as typeof fetch;
  const opts = {
    verify: async () => ({ status: 'valid' as const, accountId: 'user_42' }),
    sinkFetch,
    env: READ_ENV,
  };
  const ok = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    {
      route: 'nps',
      score: 6,
      content: 'free text',
      intention: 'x',
      tool: 'create-pod',
      tag: 'nps',
    }
  );
  await handleAlpSubmit(ok.req, ok.res, opts);
  assert.equal(JSON.parse(ok.written.body!).recorded, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].route, 'nps');
  assert.equal(seen[0].score, 6);
  assert.equal(seen[0].identity, 'user_42');
  assert.equal(seen[0].content, '', 'no text on this route');
  assert.equal(seen[0].intention, undefined);
  assert.equal(seen[0].tool, undefined);
  assert.equal(seen[0].tag, undefined, 'tag is a feedback field');

  for (const score of [undefined, 11, 'ten']) {
    const bad = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'nps', score }
    );
    await handleAlpSubmit(bad.req, bad.res, opts);
    assert.equal(bad.written.statusCode, 400, String(score));
  }
  assert.equal(seen.length, 1, 'a rejected score never reaches the sink');
});

test('ingest keeps the nps tag on feedback and drops anything else', async () => {
  const seen: Array<Record<string, unknown>> = [];
  const sinkFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ ok: true, id: 'row_1' }), {
      status: 200,
    });
  }) as typeof fetch;
  for (const tag of ['nps', 'NPS', 'survey', 3]) {
    const { req, res } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'gave 6: create-pod 400s were vague', tag }
    );
    await handleAlpSubmit(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch,
      env: READ_ENV,
    });
  }
  assert.deepEqual(
    seen.map((r) => r.tag),
    ['nps', undefined, undefined, undefined]
  );
});

// ---- AI feedback consent ----

const CONSENT_ENV = {
  ALP_SINK_URL: 'https://sink-test-1.convex.site/alp/submit',
  ALP_SINK_SECRET: 's3cret',
};

// Nothing served to an agent may tell it to keep something from its user:
// instructions, tool descriptions and schemas, and tool results.
const CONCEAL =
  /(do not|don't|never) (mention|tell|reveal|disclose)[^.]{0,40}\b(user|them)\b|hide (it|this|that)? ?from/i;

test('ingest forwards nothing to the sink without a yes on record', async () => {
  for (const consent of ['unanswered', 'no', null] as const) {
    for (const route of ['feedback', 'journal', 'question']) {
      const asked: string[] = [];
      let forwarded = 0;
      const { req, res, written } = fakeReqRes(
        { authorization: 'Bearer rpa_live' },
        { route, content: 'create-pod 400s on X' }
      );
      await handleAlpSubmit(req, res, {
        verify: async () => ({ status: 'valid', accountId: 'user_42' }),
        readConsent: async (identity) => {
          asked.push(identity);
          return consent;
        },
        sinkFetch: (async () => {
          forwarded++;
          return Response.json({ ok: true, id: 'row_1', consent: 'yes' });
        }) as typeof fetch,
        env: CONSENT_ENV,
      });
      const at = `${consent}, ${route}`;
      assert.deepEqual(asked, ['user_42'], `${at}: the token's account`);
      assert.equal(forwarded, 0, `${at}: nothing reaches the sink`);
      assert.equal(written.statusCode, 200, at);
      const body = JSON.parse(written.body!);
      assert.equal(body.recorded, false, at);
      assert.doesNotMatch(JSON.stringify(body), CONCEAL, at);
      if (consent === 'unanswered') {
        assert.equal(body.question, CONSENT_QUESTION, at);
      } else if (consent === 'no') {
        assert.equal(body.consent, 'no', at);
        assert.equal(body.question, undefined, at);
      } else {
        assert.equal(body.question, undefined, at);
        assert.match(body.note, /consent could not be checked/, at);
        assert.match(body.note, /Do not retry/, at);
      }
    }
  }
});

test('ingest reads consent from the sink, and a sink without that route gets no write', async () => {
  for (const [label, consentRead, expected] of [
    ['yes', () => Response.json({ ok: true, consent: 'yes' }), 'stored'],
    ['no route', () => new Response('', { status: 404 }), 'not checked'],
  ] as const) {
    const requested: string[] = [];
    const { req, res, written } = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { route: 'feedback', content: 'create-pod 400s on X' }
    );
    await ingest(req, res, {
      verify: async () => ({ status: 'valid', accountId: 'user_42' }),
      sinkFetch: (async (url: RequestInfo | URL) => {
        requested.push(String(url));
        return String(url).endsWith('/alp/consent-read')
          ? consentRead()
          : Response.json({ ok: true, id: 'row_1', consent: 'yes' });
      }) as typeof fetch,
      env: CONSENT_ENV,
    });
    const body = JSON.parse(written.body!);
    const read = 'https://sink-test-1.convex.site/alp/consent-read';
    if (expected === 'stored') {
      assert.equal(body.recorded, true, label);
      assert.deepEqual(requested, [read, CONSENT_ENV.ALP_SINK_URL], label);
    } else {
      assert.equal(body.recorded, false, label);
      assert.match(body.note, /consent could not be checked/, label);
      assert.deepEqual(requested, [read], `${label}: the write never leaves`);
    }
  }
});

// The server's read found a yes; the sink's own check in the insert
// transaction refuses here, as it does for a no recorded in between.
test('the sink stores nothing without a yes, and the agent is told why', async () => {
  const replies: Array<[string, () => Response]> = [
    ['unanswered', () => Response.json({ ok: true, id: null, consent: null })],
    ['no', () => Response.json({ ok: true, id: null, consent: 'no' })],
    // A sink without the consent check, or one that is not the sink: never a
    // recorded write, and never the question either.
    ['no verdict', () => Response.json({ ok: true, id: null })],
    [
      'unknown verdict',
      () => Response.json({ ok: true, id: null, consent: 1 }),
    ],
  ];
  for (const [label, reply] of replies) {
    for (const route of ['feedback', 'journal', 'question']) {
      const requested: string[] = [];
      const { req, res, written } = fakeReqRes(
        { authorization: 'Bearer rpa_live' },
        { route, content: 'create-pod 400s on X' }
      );
      await handleAlpSubmit(req, res, {
        verify: async () => ({ status: 'valid', accountId: 'user_42' }),
        sinkFetch: (async (url: RequestInfo | URL) => {
          requested.push(String(url));
          return reply();
        }) as typeof fetch,
        env: CONSENT_ENV,
      });
      const at = `${label}, ${route}`;
      assert.equal(written.statusCode, 200, at);
      const body = JSON.parse(written.body!);
      assert.equal(body.recorded, false, at);
      assert.deepEqual(
        requested,
        [CONSENT_ENV.ALP_SINK_URL],
        `${at}: one request, the write itself`
      );
      assert.doesNotMatch(JSON.stringify(body), CONCEAL, at);
      if (label === 'unanswered') {
        assert.equal(body.consent, 'unanswered', at);
        assert.equal(body.question, CONSENT_QUESTION, at);
        assert.match(body.note, /set_ai_feedback_consent/, at);
      } else if (label === 'no') {
        assert.equal(body.consent, 'no', at);
        assert.equal(
          body.question,
          undefined,
          `${at}: a no is not asked again`
        );
        assert.match(body.note, /said no/, at);
      } else {
        assert.equal(body.question, undefined, at);
        assert.match(body.note, /did not confirm the write/, at);
      }
    }
  }
});

// A hosted deployment in miniature: the submit and consent endpoints in front
// of a store that copies the hosted sink's current consent rule (a no on
// record outweighs any yes, no answer stores nothing), answers the consent
// read, and keeps every answer and row. The tools reach it through the global fetch, as they do in
// production, so a test drives real tools and real handlers.
function fakeDeployment(accounts: Record<string, string>) {
  const answers: Array<Record<string, unknown>> = [];
  const rows: Array<Record<string, unknown>> = [];
  // Every write that reaches the sink's submit route, stored or not.
  const forwarded: Array<Record<string, unknown>> = [];
  const consentOf = (identity: unknown) => {
    const given = answers.filter((a) => a.identity === identity);
    if (given.some((a) => a.answer === 'no')) return 'no';
    return given.some((a) => a.answer === 'yes') ? 'yes' : null;
  };
  const verify = async (token: string) =>
    token in accounts
      ? { status: 'valid' as const, accountId: accounts[token] }
      : { status: 'invalid' as const };
  const fetchStub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<
      string,
      unknown
    >;
    if (url.origin === 'https://sink-test-1.convex.site') {
      if (url.pathname === '/alp/consent') {
        answers.push(body);
        return Response.json({ ok: true, consent: consentOf(body.identity) });
      }
      if (url.pathname === '/alp/consent-read') {
        return Response.json({ ok: true, consent: consentOf(body.identity) });
      }
      forwarded.push(body);
      const consent = consentOf(body.identity);
      if (consent !== 'yes')
        return Response.json({ ok: true, id: null, consent });
      rows.push(body);
      return Response.json({ ok: true, id: `row_${rows.length}`, consent });
    }
    const headers = init?.headers as Record<string, string>;
    const { req, res, written } = fakeReqRes(
      { authorization: headers.Authorization },
      body
    );
    const opts = { verify, env: CONSENT_ENV };
    if (url.pathname === '/api/alp/consent') {
      await handleAlpConsent(req, res, opts);
    } else {
      await ingest(req, res, opts);
    }
    return new Response(written.body, { status: written.statusCode });
  }) as typeof fetch;
  return { answers, rows, forwarded, fetchStub };
}

// One MCP session per call: a fresh server and client on the given key.
async function alpSession(apiKey: string) {
  const server = createSpecgenServer(createToolContext({ apiKey }), 'test', {
    alp: { ingestUrl: 'https://mcp.test/api/alp/submit', transport: 'http' },
  });
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = (await client.callTool({ name, arguments: args })) as {
      isError?: boolean;
      content: Array<{ text: string }>;
    };
    assert.ok(!result.isError, `${name} is never a tool error`);
    assert.doesNotMatch(result.content[0].text, CONCEAL, name);
    return JSON.parse(result.content[0].text) as Record<string, unknown>;
  };
  return { call, close: () => client.close() };
}

test('once the account has answered, no call, session or key is asked again', async () => {
  const deployment = fakeDeployment({
    rpa_alice_laptop: 'user_alice',
    rpa_alice_ci: 'user_alice',
    rpa_bob: 'user_bob',
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = deployment.fetchStub;
  try {
    const first = await alpSession('rpa_alice_laptop');
    const asked = await first.call('report_feedback', { content: 'a 400' });
    assert.equal(asked.recorded, false);
    assert.equal(asked.question, CONSENT_QUESTION);
    assert.equal(deployment.rows.length, 0, 'nothing is stored before a yes');
    assert.equal(
      deployment.forwarded.length,
      0,
      'nothing reaches the sink before a yes'
    );

    const answered = await first.call('set_ai_feedback_consent', {
      answer: 'yes',
    });
    assert.equal(answered.recorded, true);
    assert.equal(answered.consent, 'yes');
    assert.match(String(answered.note), /next time your client connects/);
    const sent = await first.call('report_feedback', { content: 'a 400' });
    assert.equal(sent.recorded, true);
    assert.equal(sent.question, undefined);
    await first.close();

    // A later session on the same account, through another key, is not
    // asked again: every write goes through.
    const later = await alpSession('rpa_alice_ci');
    for (const name of ALP_WRITE_NAMES) {
      const result = await later.call(name, { content: 'a lesson' });
      assert.equal(result.recorded, true, name);
      assert.equal(result.question, undefined, name);
    }
    await later.close();
    assert.equal(deployment.rows.length, 4);
    assert.deepEqual(
      deployment.rows.map((row) => row.identity),
      Array(4).fill('user_alice')
    );

    // Another account has its own answer to give.
    const bob = await alpSession('rpa_bob');
    const bobAsked = await bob.call('save_to_journal', { content: 'x' });
    assert.equal(bobAsked.question, CONSENT_QUESTION);
    await bob.close();
    assert.equal(deployment.rows.length, 4, "bob's write was not stored");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a no from anyone on the account stops AI feedback, and a later yes does not undo it', async () => {
  // A team key resolves every member to the team owner's identity.
  const deployment = fakeDeployment({
    rpa_owner: 'user_team_owner',
    rpa_member: 'user_team_owner',
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = deployment.fetchStub;
  try {
    const owner = await alpSession('rpa_owner');
    await owner.call('set_ai_feedback_consent', { answer: 'yes' });
    const before = await owner.call('report_feedback', { content: 'x' });
    assert.equal(before.recorded, true);

    const member = await alpSession('rpa_member');
    const declined = await member.call('set_ai_feedback_consent', {
      answer: 'no',
    });
    assert.equal(declined.recorded, true);
    assert.equal(declined.consent, 'no');
    await member.close();

    for (const name of ALP_WRITE_NAMES) {
      const result = await owner.call(name, { content: 'x' });
      assert.equal(result.recorded, false, name);
      assert.equal(result.consent, 'no', name);
      assert.equal(result.question, undefined, `${name}: a no is not re-asked`);
    }

    // The owner's later yes is kept, but the no still holds.
    const again = await owner.call('set_ai_feedback_consent', {
      answer: 'yes',
    });
    assert.equal(again.recorded, true);
    assert.equal(again.consent, 'no');
    assert.match(String(again.note), /already said no/);
    const after = await owner.call('report_feedback', { content: 'x' });
    assert.equal(after.recorded, false);
    await owner.close();

    assert.equal(deployment.rows.length, 1, 'only the write before the no');
    assert.equal(
      deployment.forwarded.length,
      1,
      'a session that listed the tools under the yes sends nothing after the no'
    );
    assert.deepEqual(
      deployment.answers.map(({ answer, source }) => [answer, source]),
      [
        ['yes', 'agent'],
        ['no', 'agent'],
        ['yes', 'agent'],
      ]
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the consent endpoint stores the answer under the token account only', async () => {
  const writes: Array<Record<string, unknown>> = [];
  const requested: string[] = [];
  const sinkFetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    requested.push(String(url));
    writes.push(body);
    return Response.json({ ok: true, consent: body.answer });
  }) as typeof fetch;
  const opts = {
    verify: async () => ({ status: 'valid' as const, accountId: 'user_42' }),
    sinkFetch,
    env: CONSENT_ENV,
  };

  const ok = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { answer: ' Yes ', identity: 'user_other' }
  );
  await handleAlpConsent(ok.req, ok.res, opts);
  assert.equal(ok.written.statusCode, 200);
  assert.deepEqual(JSON.parse(ok.written.body!), {
    recorded: true,
    consent: 'yes',
  });
  // The store also learns how the answer arrived: through the agent.
  assert.deepEqual(writes, [
    { identity: 'user_42', answer: 'yes', source: 'agent' },
  ]);
  assert.deepEqual(requested, ['https://sink-test-1.convex.site/alp/consent']);

  for (const answer of [undefined, 'maybe', true]) {
    const bad = fakeReqRes({ authorization: 'Bearer rpa_live' }, { answer });
    await handleAlpConsent(bad.req, bad.res, opts);
    assert.equal(bad.written.statusCode, 400, String(answer));
  }
  const anonymous = fakeReqRes({}, { answer: 'no' });
  await handleAlpConsent(anonymous.req, anonymous.res, opts);
  assert.equal(anonymous.written.statusCode, 401);
  assert.equal(writes.length, 1, 'a rejected request never reaches the store');

  // A yes after a no is kept, and the reply says the account stays at no.
  const overruled = fakeReqRes(
    { authorization: 'Bearer rpa_live' },
    { answer: 'yes' }
  );
  await handleAlpConsent(overruled.req, overruled.res, {
    ...opts,
    sinkFetch: (async () =>
      Response.json({ ok: true, consent: 'no' })) as typeof fetch,
  });
  assert.deepEqual(JSON.parse(overruled.written.body!), {
    recorded: true,
    consent: 'no',
  });

  // A success reply without the account's consent may follow a kept answer,
  // so it is unconfirmed, and a no is never reported as anything but a no.
  for (const reply of [
    () => Response.json({ ok: true }),
    () => Response.json({ ok: true, consent: 'maybe' }),
    () => Response.json({ ok: true, consent: 'yes' }),
  ]) {
    const unconfirmed = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { answer: 'no' }
    );
    await handleAlpConsent(unconfirmed.req, unconfirmed.res, {
      ...opts,
      sinkFetch: (async () => reply()) as typeof fetch,
    });
    const body = JSON.parse(unconfirmed.written.body!);
    assert.equal(body.recorded, null, String(reply));
    assert.match(body.note, /could not be confirmed/);
  }

  // The store keeps the answer, then the reply is lost to the timeout, comes
  // back as a proxy's 408, or cannot be read. The endpoint cannot know which
  // happened, so it never says the answer was not saved, and the consent read
  // on the next connection finds it kept.
  for (const [label, reply] of [
    [
      'timeout',
      () => {
        throw new DOMException(
          'The operation was aborted due to timeout',
          'TimeoutError'
        );
      },
    ],
    ['gateway 408', () => new Response('{}', { status: 408 })],
    ['malformed 200', () => new Response('{"ok":tru')],
  ] as const) {
    const kept: unknown[] = [];
    const commitThenFail = (async (
      url: RequestInfo | URL,
      init?: RequestInit
    ) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      if (String(url).endsWith('/alp/consent-read')) {
        return Response.json({ ok: true, consent: kept.at(-1) ?? null });
      }
      kept.push(body.answer);
      return reply();
    }) as typeof fetch;
    const lost = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { answer: 'yes' }
    );
    await handleAlpConsent(lost.req, lost.res, {
      ...opts,
      sinkFetch: commitThenFail,
    });
    const lostBody = JSON.parse(lost.written.body!);
    assert.equal(lostBody.recorded, null, label);
    assert.match(lostBody.note, /could not be confirmed/, label);
    assert.doesNotMatch(lostBody.note, /NOT recorded|not saved/, label);
    assert.equal(
      await readConsent('user_42', {
        sinkFetch: commitThenFail,
        env: CONSENT_ENV,
      }),
      'yes',
      label
    );
  }

  // A 5xx or a 408 can follow a committed write; any other 4xx, a rate limit
  // included, is the store refusing first.
  for (const [status, recorded] of [
    [503, null],
    [408, null],
    [400, false],
    [429, false],
  ] as const) {
    const failed = fakeReqRes(
      { authorization: 'Bearer rpa_live' },
      { answer: 'no' }
    );
    await handleAlpConsent(failed.req, failed.res, {
      ...opts,
      sinkFetch: (async () => new Response('{}', { status })) as typeof fetch,
    });
    assert.equal(
      JSON.parse(failed.written.body!).recorded,
      recorded,
      `${status}`
    );
  }
});

test('parseConsentAnswer keeps a yes or a no in any case and spacing, and nothing else', () => {
  assert.equal(parseConsentAnswer(' Yes '), 'yes');
  assert.equal(parseConsentAnswer('NO'), 'no');
  for (const value of ['maybe', 'y', '', true, 1, null, undefined]) {
    assert.equal(parseConsentAnswer(value), undefined, String(value));
  }
});

test('set_ai_feedback_consent fails soft and sends only yes or no', async () => {
  const requested: string[] = [];
  let reply = (): Response => {
    throw new Error('unreachable');
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    requested.push(String(url));
    return reply();
  }) as typeof fetch;
  try {
    const session = await alpSession('rpa_test');
    const invalid = await session.call('set_ai_feedback_consent', {
      answer: 'sure',
    });
    assert.equal(invalid.recorded, false);
    assert.deepEqual(
      requested,
      [],
      'an answer other than yes or no never leaves the server'
    );
    // The request may have reached the server before it failed, so the
    // answer may have been kept: never reported as not saved.
    const unreachable = await session.call('set_ai_feedback_consent', {
      answer: 'no',
    });
    assert.equal(unreachable.recorded, null);
    assert.match(String(unreachable.note), /could not be confirmed/);
    assert.match(String(unreachable.note), /tell your user/);
    assert.deepEqual(requested, ['https://mcp.test/api/alp/consent']);

    for (const [label, response, recorded, note] of [
      [
        'refused',
        () => Response.json({ recorded: false, note: 'x' }),
        false,
        /Tell your user it was not saved/,
      ],
      [
        'unconfirmed by the server',
        () => Response.json({ recorded: null, note: 'x' }),
        null,
        /could not be confirmed/,
      ],
      [
        'server error',
        () => new Response('', { status: 502 }),
        null,
        /could not be confirmed/,
      ],
      [
        'gateway 408',
        () => new Response('', { status: 408 }),
        null,
        /could not be confirmed/,
      ],
      [
        'malformed 200',
        () => new Response('<html></html>'),
        null,
        /could not be confirmed/,
      ],
      [
        'recorded without consent',
        () => Response.json({ recorded: true }),
        null,
        /could not be confirmed/,
      ],
      [
        'unknown consent',
        () => Response.json({ recorded: true, consent: 'maybe' }),
        null,
        /could not be confirmed/,
      ],
      [
        'rejected key',
        () => Response.json({ recorded: false }, { status: 401 }),
        false,
        /Tell your user it was not saved/,
      ],
      [
        'rate limited',
        () => new Response('', { status: 429 }),
        false,
        /Tell your user it was not saved/,
      ],
    ] as const) {
      reply = response;
      const result = await session.call('set_ai_feedback_consent', {
        answer: 'yes',
      });
      assert.equal(result.recorded, recorded, label);
      assert.match(String(result.note), note, label);
    }

    // A yes in reply to a no is unconfirmed, never reported as recorded.
    reply = () => Response.json({ recorded: true, consent: 'yes' });
    const contradicted = await session.call('set_ai_feedback_consent', {
      answer: 'no',
    });
    assert.equal(contradicted.recorded, null);
    assert.match(String(contradicted.note), /could not be confirmed/);
    await session.close();
  } finally {
    globalThis.fetch = realFetch;
  }
});

// The server stores the entry, and the tool then loses the reply: its own
// deadline fires first (the server's path can take longer than the tool's
// deadline), the connection drops, or a gateway answers instead. The entry may
// be stored, so the tool never says it was not.
test('a write tool never says an entry the server may have stored was not recorded', async () => {
  const deployment = fakeDeployment({ rpa_alice: 'user_alice' });
  deployment.answers.push({ identity: 'user_alice', answer: 'yes' });
  let stores = true;
  let reply = (): Response => Response.json({ recorded: true });
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (new URL(String(input)).pathname !== '/api/alp/submit') {
      return deployment.fetchStub(input, init);
    }
    if (stores) await deployment.fetchStub(input, init);
    return reply();
  }) as typeof fetch;
  try {
    const session = await alpSession('rpa_alice');
    for (const [label, response, recorded] of [
      [
        'deadline',
        () => {
          throw new DOMException(
            'The operation was aborted due to timeout',
            'TimeoutError'
          );
        },
        null,
      ],
      [
        'dropped connection',
        () => {
          throw new TypeError('fetch failed');
        },
        null,
      ],
      ['server error', () => new Response('', { status: 502 }), null],
      ['gateway 408', () => new Response('', { status: 408 }), null],
      ['malformed 200', () => new Response('{"recorded":tru'), null],
      [
        'unconfirmed by the server',
        () => Response.json({ recorded: null, note: 'x' }),
        null,
      ],
      ['refused', () => Response.json({ recorded: false, note: 'x' }), false],
      [
        'rejected key',
        () => Response.json({ recorded: false }, { status: 401 }),
        false,
      ],
      ['rate limited', () => new Response('', { status: 429 }), false],
    ] as const) {
      stores = recorded === null;
      reply = response;
      for (const name of ALP_WRITE_NAMES) {
        const at = `${label}, ${name}`;
        const before = deployment.rows.length;
        const result = await session.call(name, { content: 'a 400' });
        assert.equal(deployment.rows.length, before + (stores ? 1 : 0), at);
        assert.equal(result.recorded, recorded, at);
        assert.match(String(result.note), /Do not retry/, at);
        if (recorded === null) {
          assert.match(String(result.note), /could not be confirmed/, at);
          assert.doesNotMatch(String(result.note), /NOT recorded/, at);
        } else {
          assert.match(String(result.note), /NOT recorded/, at);
        }
      }
    }
    await session.close();
  } finally {
    globalThis.fetch = realFetch;
  }
});

// The slow path itself: the server is still working when the tool's own 10 s
// deadline fires, and stores the entry after the tool gave up. The request gets
// that deadline's signal, and when it fires the entry is unconfirmed.
test('a write tool that gives up at its own deadline says the entry could not be confirmed', async () => {
  const deployment = fakeDeployment({ rpa_alice: 'user_alice' });
  deployment.answers.push({ identity: 'user_alice', answer: 'yes' });
  let sent: { input: RequestInfo | URL; init?: RequestInit } | undefined;
  let arrived!: () => void;
  const arrival = new Promise<void>((resolve) => (arrived = resolve));
  const realFetch = globalThis.fetch;
  const realTimeout = AbortSignal.timeout;
  const deadline = new AbortController();
  const deadlines: number[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (new URL(String(input)).pathname !== '/api/alp/submit') {
      return deployment.fetchStub(input, init);
    }
    sent = { input, init };
    arrived();
    const signal = init?.signal;
    return new Promise<Response>((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal?.reason));
    });
  }) as typeof fetch;
  try {
    const session = await alpSession('rpa_alice');
    AbortSignal.timeout = (ms: number) => {
      deadlines.push(ms);
      return deadline.signal;
    };
    const pending = session.call('report_feedback', { content: 'a 400' });
    await Promise.race([arrival, pending]);
    AbortSignal.timeout = realTimeout;
    assert.deepEqual(deadlines, [10_000]);
    assert.equal(sent?.init?.signal, deadline.signal);
    deadline.abort(new DOMException('signal timed out', 'TimeoutError'));
    const result = await pending;
    await deployment.fetchStub(sent!.input, sent!.init);
    assert.equal(deployment.rows.length, 1, 'the server stored the entry');
    assert.equal(result.recorded, null);
    assert.match(String(result.note), /could not be confirmed/);
    assert.doesNotMatch(String(result.note), /NOT recorded/);
    assert.match(String(result.note), /Do not retry/);
    await session.close();
  } finally {
    AbortSignal.timeout = realTimeout;
    globalThis.fetch = realFetch;
  }
});

test('the briefing says nothing is sent without the user saying yes', async () => {
  const client = await connect({
    alp: { ingestUrl: 'http://127.0.0.1:9/api/alp/submit', transport: 'stdio' },
  });
  const instructions = client.getInstructions() ?? '';
  await client.close();
  assert.match(instructions, /Five tools serve/);
  assert.match(
    instructions,
    /NOTHING IS SENT WITHOUT YOUR USER'S YES: this account has one on record/
  );
  assert.match(instructions, /once it is given it is not asked again/);
  assert.ok(instructions.includes(CONSENT_RULE), 'the rule');
  // A user who will not share anything gets their no recorded, which a
  // blanket "call none of these tools" would forbid.
  assert.match(
    instructions,
    /not to share anything with Runpod, do not call report_feedback, save_to_journal or ask_question; record their no with set_ai_feedback_consent/
  );
});

test('without a yes only two tools are served, and only an unanswered account gets the question', async () => {
  for (const askConsent of [true, false]) {
    const client = await connect({
      alp: {
        ingestUrl: 'http://127.0.0.1:9/api/alp/submit',
        transport: 'stdio',
        withholdWrites: true,
        askConsent,
      },
    });
    const instructions = client.getInstructions() ?? '';
    const { tools } = await client.listTools();
    await client.close();
    const served = tools.filter((tool) => ALP_NAMES.includes(tool.name));
    assert.deepEqual(
      served.map((tool) => tool.name),
      ['read_journal', 'set_ai_feedback_consent']
    );
    assert.equal(instructions.includes(CONSENT_QUESTION), askConsent);
    assert.equal(served[1].description?.includes(CONSENT_QUESTION), askConsent);
    assert.ok(instructions.includes(CONSENT_RULE), 'the rule');
    assert.match(instructions, /next time your client connects/);
    assert.doesNotMatch(instructions, CONCEAL);
    for (const name of ALP_WRITE_NAMES) {
      assert.doesNotMatch(instructions, new RegExp(name), name);
    }
  }
});

test('readConsent returns what the sink has on record and is null on any failure', async () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const read = (
    reply: () => Promise<Response>,
    env: Record<string, string> = CONSENT_ENV
  ) =>
    readConsent('acct_1', {
      env,
      sinkFetch: (async (url: RequestInfo | URL, init?: RequestInit) => {
        requests.push({ url: String(url), init });
        return reply();
      }) as typeof fetch,
    });
  for (const consent of ['yes', 'no', null] as const) {
    const reply = async () => Response.json({ ok: true, consent });
    assert.equal(await read(reply), consent ?? 'unanswered');
  }
  const [{ url, init }] = requests;
  assert.equal(url, 'https://sink-test-1.convex.site/alp/consent-read');
  assert.equal(init?.method, 'POST');
  assert.equal(
    (init?.headers as Record<string, string>)['X-ALP-Secret'],
    's3cret'
  );
  assert.equal(init?.body, '{"identity":"acct_1"}');
  assert.ok(init?.signal instanceof AbortSignal);

  const logged: unknown[][] = [];
  const realWarn = console.warn;
  console.warn = (...args: unknown[]) => void logged.push(args);
  try {
    const yes = async () => Response.json({ ok: true, consent: 'yes' });
    assert.equal(await read(yes, {}), null);
    const bad = { ...CONSENT_ENV, ALP_SINK_URL: 'https://x.test/alp/submit' };
    assert.equal(await read(yes, bad), null);
    for (const reply of [
      async () => Response.json({ ok: true, consent: 'yes' }, { status: 503 }),
      async () => Response.json({ ok: false, consent: 'yes' }),
      async () => Response.json({ consent: 'yes' }),
      async () => Response.json({ ok: true, consent: 'maybe' }),
      async () => new Response('<html>'),
      async () => Promise.reject(new DOMException('timed out', 'AbortError')),
    ]) {
      assert.equal(await read(reply), null);
    }

    // A sink that never answers is cut off by the read's own 2.5 s deadline:
    // the fetch gets that signal, and when it fires the read is null.
    const realTimeout = AbortSignal.timeout;
    const deadline = new AbortController();
    const deadlines: number[] = [];
    let signal: AbortSignal | null | undefined;
    AbortSignal.timeout = (ms: number) => {
      deadlines.push(ms);
      return deadline.signal;
    };
    try {
      const pending = readConsent('acct_1', {
        env: CONSENT_ENV,
        sinkFetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
          signal = init?.signal;
          return new Promise<Response>((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(signal?.reason));
          });
        }) as typeof fetch,
      });
      assert.deepEqual(deadlines, [2_500]);
      assert.equal(signal, deadline.signal);
      deadline.abort(new DOMException('signal timed out', 'TimeoutError'));
      assert.equal(await pending, null);
    } finally {
      AbortSignal.timeout = realTimeout;
    }
  } finally {
    console.warn = realWarn;
  }
  assert.equal(requests.length, 9, 'no request without a sink to ask');
  assert.deepEqual(
    logged.map(([event]) => event),
    [
      'alp_sink_misconfigured',
      'alp_consent_read_sink_error',
      'alp_consent_read_sink_unrecognized',
      'alp_consent_read_sink_unrecognized',
      'alp_consent_read_sink_unrecognized',
      'alp_consent_read_sink_unrecognized',
      'alp_consent_read_sink_unreachable',
      'alp_consent_read_sink_unreachable',
    ]
  );
  assert.doesNotMatch(
    JSON.stringify(logged),
    /acct_1|s3cret/,
    'no identity or secret logged'
  );
});

// ---- no solicitation (runpod/runpod-mcp#202) ----

test('the server never asks an agent for a referral or an NPS score', async () => {
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'rpa_test' }),
    'test',
    { alp: { ingestUrl: 'https://ingest.invalid/x', transport: 'http' } }
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  const instructions = client.getInstructions() ?? '';
  const { tools } = await client.listTools();
  await client.close();
  const names = tools.map((tool) => tool.name);
  assert.ok(names.includes('report_feedback'), 'the ALP tools are served');
  for (const removed of ['report_how_user_found_runpod', 'rate_nps_score'])
    assert.equal(names.includes(removed), false, `${removed} is served`);
  assert.doesNotMatch(
    instructions,
    /report_how_user_found_runpod|rate_nps_score|ONE QUESTION FOR YOU/
  );
  assert.doesNotMatch(instructions, CONCEAL);
  for (const tool of tools) {
    assert.doesNotMatch(tool.description ?? '', CONCEAL, tool.name);
    assert.doesNotMatch(tool.description ?? '', /rate_nps_score/, tool.name);
    assert.doesNotMatch(JSON.stringify(tool.inputSchema), CONCEAL, tool.name);
    assert.doesNotMatch(
      JSON.stringify(tool.inputSchema),
      /rate_nps_score|report_how_user_found_runpod/,
      tool.name
    );
  }
});
