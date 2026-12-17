// Phase-1 ops seam: caller hashing, the rate-limit stub, and the denial path
// through a real MCP round trip (in-memory transport, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { callerId, noopRateLimiter } from '#src/specgen/ops';
import { createSpecgenServer } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';

test('callerId is stable per token, distinct across tokens, never the token', () => {
  const a = callerId('rpa_secret_A');
  assert.equal(a, callerId('rpa_secret_A'));
  assert.notEqual(a, callerId('rpa_secret_B'));
  assert.equal(a.length, 12);
  assert.ok(!a.includes('rpa'));
  assert.equal(callerId(undefined), 'anonymous');
});

test('noop limiter always admits', async () => {
  assert.deepEqual(await noopRateLimiter('c', 'list-pods'), { allowed: true });
});

test('a denying limiter surfaces as a retryable tool error, not a crash', async () => {
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'rpa_test' }),
    'test',
    { rateLimiter: async () => ({ allowed: false, retryAfterS: 30 }) }
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  const res = (await client.callTool({ name: 'list-pods', arguments: {} })) as {
    isError?: boolean;
    content: { text: string }[];
  };
  assert.equal(res.isError, true);
  const body = JSON.parse(res.content[0].text);
  assert.match(body.error, /Rate limited/);
  assert.match(body.hint, /~30s/);
  await client.close();
});

test('the tracking fetch wrapper preserves Headers-instance auth headers', async () => {
  const { createToolContext } = await import('../src/specgen/context.js');
  const seen: Record<string, string>[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    // Headers may arrive inside a Request (openapi-fetch) or via init.
    const h =
      input instanceof Request ? input.headers : new Headers(init?.headers);
    seen.push({
      auth: h.get('authorization') ?? '',
      ua: h.get('user-agent') ?? '',
    });
    return new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const ctx = createToolContext({
      apiKey: 'rpa_test',
      tracking: { transport: 'stdio', serverVersion: 'test' },
    });
    // The SDK passes a Headers instance — the case the wrapper must survive.
    await ctx.sdk.GET('/v2/pods');
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(seen.length, 1);
  assert.equal(
    seen[0].auth,
    'Bearer rpa_test',
    'Authorization must survive the merge'
  );
  assert.match(seen[0].ua, /runpod-mcp-server\/test .*transport=stdio/);
});

test('SDK requests carry a deadline: a silent host becomes a 504 tool result, not a hang', async () => {
  const { createToolContext } = await import('../src/specgen/context.js');
  const { runTool } = await import('../src/specgen/tools/util.js');
  const realFetch = globalThis.fetch;
  // A host that accepts the request and never answers: resolve only when the
  // request's signal aborts. Without a deadline this promise never settles —
  // the exact leak PR #83 fixed on the old surface.
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const signal =
      init?.signal ?? (input instanceof Request ? input.signal : undefined);
    return new Promise((_, reject) => {
      assert.ok(signal, 'SDK fetch must carry an AbortSignal');
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      });
    });
  };
  try {
    const ctx = createToolContext({
      apiKey: 'rpa_test',
      tracking: { transport: 'stdio', serverVersion: 'test' },
      sdkTimeoutMs: 50,
    });
    const started = Date.now();
    const result = await runTool(async () => {
      await ctx.sdk.GET('/v2/pods');
      return { ok: true, status: 200, payload: {} };
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 504);
    assert.ok(
      Date.now() - started < 5_000,
      'must fail by the deadline, not the platform reaper'
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a WAF-style empty-body 429 surfaces as a failed call with the header wait, end to end', async () => {
  const { createSpecgenServer } = await import('../src/specgen/server.js');
  const { createToolContext } = await import('../src/specgen/context.js');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { InMemoryTransport } = await import(
    '@modelcontextprotocol/sdk/inMemory.js'
  );
  const realFetch = globalThis.fetch;
  // Empty body + Content-Length: 0 — openapi-fetch returns error: undefined
  // for this, and Retry-After is the only usable signal.
  globalThis.fetch = async () =>
    new Response(null, {
      status: 429,
      headers: { 'content-length': '0', 'retry-after': '1724' },
    });
  try {
    const server = createSpecgenServer(
      // Retries off: this pins the un-retried surface behavior; retry tuning
      // has its own bound in context.ts (SDK_RETRY).
      createToolContext({ apiKey: 'rpa_test', sdkRetry: false }),
      'test'
    );
    const client = new Client({ name: 'test', version: '1' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);
    const res = (await client.callTool({
      name: 'list-pods',
      arguments: {},
    })) as { isError?: boolean; content: { text: string }[] };
    assert.equal(
      res.isError,
      true,
      'an empty-body 429 must not read as success'
    );
    const body = JSON.parse(res.content[0].text) as { hint?: string };
    // The TOP-LEVEL hint (the recovery channel bare clients read) must carry
    // the header-derived wait, not the generic "pause briefly" text.
    assert.match(body.hint ?? '', /1724s/);
    await client.close();
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a runtime-plane 429 hint survives runTool nesting to the top-level hint', async () => {
  const { runTool } = await import('../src/specgen/tools/util.js');
  const { HttpError } = await import('../src/specgen/clients/http-error.js');
  const { withRateLimitHint } = await import('../src/_shared/rate-limit.js');
  // The runtime client throws HttpError with the enriched payload; runTool
  // nests it under `detail`. The server merge must find detail.hint.
  const headers = new Headers({ 'retry-after': '90' });
  const result = await runTool(async () => {
    throw new HttpError(
      'Runpod runtime API error (429)',
      429,
      withRateLimitHint({ error: 'rate limit exceeded' }, headers)
    );
  });
  const payload = result.payload as { detail?: { hint?: string } };
  const topLevelHint =
    (payload as { hint?: string }).hint ?? payload.detail?.hint;
  assert.match(topLevelHint ?? '', /90s/);
});

test('boundedFetch deadline covers the body read, not just the headers', async () => {
  const { boundedFetch } = await import(
    '../src/specgen/clients/bounded-fetch.js'
  );
  // A backend that sends headers plus a partial body, then stalls forever:
  // the regression cleared the timer when headers arrived, leaving .text()
  // unbounded until the platform reaper.
  let sourceController: ReadableStreamDefaultController<Uint8Array>;
  const stalled = new ReadableStream<Uint8Array>({
    start(controller) {
      sourceController = controller;
      controller.enqueue(new TextEncoder().encode('{"partial":'));
      // never closes
    },
  });
  const stubFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const signal = init?.signal;
    // Tie the stream's fate to the abort signal like a real socket: the
    // source errors when the request is aborted.
    signal?.addEventListener('abort', () => {
      sourceController.error(signal.reason);
    });
    return new Response(stalled, {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  const started = Date.now();
  const response = await boundedFetch(stubFetch, 50)('https://x.test/');
  await assert.rejects(
    () => response.text(),
    (err: unknown) =>
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError'),
    'the mid-body stall must abort at the deadline'
  );
  assert.ok(Date.now() - started < 5_000);
});

test('the stdio handshake clientInfo lands in the outbound User-Agent', async () => {
  const { createSpecgenServer } = await import('../src/specgen/server.js');
  const { createToolContext } = await import('../src/specgen/context.js');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { InMemoryTransport } = await import(
    '@modelcontextprotocol/sdk/inMemory.js'
  );
  const realFetch = globalThis.fetch;
  const agents: string[] = [];
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const h =
      input instanceof Request ? input.headers : new Headers(init?.headers);
    agents.push(h.get('user-agent') ?? '');
    return new Response('{}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const server = createSpecgenServer(
      createToolContext({
        apiKey: 'rpa_test',
        tracking: { transport: 'stdio', serverVersion: 'test' },
        sdkRetry: false,
      }),
      'test'
    );
    const client = new Client({ name: 'claude-code', version: '9.9.9' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);
    await client.callTool({ name: 'list-pods', arguments: {} });
    await client.close();
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(agents.length, 1);
  assert.match(agents[0], /client=claude-code; client_version=9\.9\.9/);
  assert.match(agents[0], /surface=v2/);
});

test('SDK preserves the caller deadline through Request and tracking wrappers', async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  const reason = new DOMException('diagnosis deadline', 'TimeoutError');
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const signal =
      init?.signal ?? (input instanceof Request ? input.signal : undefined);
    assert.ok(signal);
    return new Promise<Response>((_resolve, reject) => {
      if (signal.aborted) reject(signal.reason);
      else {
        signal.addEventListener('abort', () => reject(signal.reason), {
          once: true,
        });
      }
      controller.abort(reason);
    });
  };
  try {
    const ctx = createToolContext({
      apiKey: 'fake',
      sdkTimeoutMs: 100,
      tracking: { transport: 'http', serverVersion: 'test' },
    });
    await assert.rejects(
      ctx.sdk.GET('/v2/serverless/{id}/workers', {
        params: { path: { id: 'fake' } },
        signal: controller.signal,
      }),
      (error: unknown) => error === reason
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('boundedFetch honors an already aborted init signal', async () => {
  const { boundedFetch } = await import(
    '../src/specgen/clients/bounded-fetch.js'
  );
  const reason = new DOMException('cancelled', 'AbortError');
  const stub = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(init?.signal?.aborted, true);
    throw init?.signal?.reason;
  }) as typeof fetch;
  await assert.rejects(
    boundedFetch(stub, 100)('https://example.invalid', {
      signal: AbortSignal.abort(reason),
    }),
    (error: unknown) => error === reason
  );
});

// The deadline must cover the whole operation, retries included. The SDK's
// retry layer used to wrap our bounded fetch, so every attempt got a fresh
// timer: three attempts that each stalled just under the deadline took 2.58x
// the budget (~77s at the real 30s, against a 60s reap). Retries now run
// UNDER one timer. Sized so the retried path would need ~3x to finish.
test('the SDK deadline spans all retry attempts, not one attempt each', async () => {
  const { createToolContext } = await import('../src/specgen/context.js');
  const realFetch = globalThis.fetch;
  const BUDGET = 120;
  let attempts = 0;
  // Each attempt stalls for most of the budget, then returns a retryable 503.
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    attempts++;
    const signal =
      init?.signal ?? (input instanceof Request ? input.signal : undefined);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, BUDGET - 30);
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(signal.reason);
        },
        { once: true }
      );
    });
    return new Response('{"detail":"busy"}', {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const ctx = createToolContext({
      apiKey: 'rpa_test',
      sdkTimeoutMs: BUDGET,
      sdkRetry: {
        maxAttempts: 3,
        minBackoffMs: 1,
        maxBackoffMs: 2,
        maxRetryAfterMs: 2,
      },
    });
    const started = Date.now();
    let outcome: 'threw' | 'returned' = 'returned';
    try {
      await ctx.sdk.GET('/v2/pods');
    } catch {
      outcome = 'threw';
    }
    const elapsed = Date.now() - started;
    // One shared deadline: aborted on the SECOND attempt, well under 2 budgets.
    assert.ok(
      elapsed < BUDGET * 1.75,
      `took ${elapsed}ms for a ${BUDGET}ms deadline (${(elapsed / BUDGET).toFixed(2)}x) — retries are escaping the deadline`
    );
    assert.equal(outcome, 'threw', 'the operation must fail at the deadline');
    assert.ok(
      attempts >= 2,
      `retry layer must still be active (attempts=${attempts})`
    );
    assert.ok(
      attempts < 3,
      `a third attempt started past the deadline (attempts=${attempts})`
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('boundedFetch interrupts an uncooperative fetch and body', async () => {
  const { boundedFetch } = await import(
    '../src/specgen/clients/bounded-fetch.js'
  );
  const never = new Promise<Response>(() => {});
  await assert.rejects(
    boundedFetch(() => never, 20)('https://example.invalid'),
    { name: 'TimeoutError' }
  );
  const body = new ReadableStream<Uint8Array>();
  const response = await boundedFetch(
    async () => new Response(body),
    20
  )('https://example.invalid');
  await assert.rejects(response.text(), { name: 'TimeoutError' });
  assert.equal(body.locked, false);
});
