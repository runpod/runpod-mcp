// The structured error envelope (src/specgen/errors.ts): every failed tool
// result carries {code, message, temporary, ...} in structuredContent, built
// from typed metadata, while the legacy text stays as it was.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  createSpecgenServer,
  type SpecgenServerOptions,
} from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { collectJobStream } from '#src/specgen/tools/jobs';
import { HttpError } from '#src/specgen/clients/http-error';
import { runTool } from '#src/specgen/tools/util';
import { toErrorEnvelope, type ErrorEnvelope } from '#src/specgen/errors';
import { rateLimitWaitSeconds } from '#src/_shared/rate-limit';

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>;

const json = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

async function withServer(
  route: Route,
  run: (client: Client, requests: string[]) => Promise<void>,
  opts: SpecgenServerOptions = {}
) {
  const original = globalThis.fetch;
  const requests: string[] = [];
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit
  ) => {
    const url = input instanceof Request ? input.url : String(input);
    requests.push(url);
    return route(url, init);
  }) as typeof fetch;
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'fake', sdkRetry: false }),
    'test',
    opts
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(st), client.connect(ct)]);
    await run(client, requests);
  } finally {
    await client.close();
    await server.close();
    globalThis.fetch = original;
  }
}

function envelope(result: Awaited<ReturnType<Client['callTool']>>) {
  assert.equal(result.isError, true);
  return result.structuredContent as unknown as ErrorEnvelope;
}

const legacy = (result: Awaited<ReturnType<Client['callTool']>>) =>
  JSON.parse((result.content as Array<{ text: string }>)[0].text);

test('REST failures map to codes, with the real upstream status', async () => {
  const cases: Array<[number, string, boolean]> = [
    [401, 'unauthenticated', false],
    [402, 'insufficient_balance', false],
    [403, 'forbidden', false],
    [404, 'not_found', false],
    [409, 'conflict', false],
    [500, 'upstream_error', true],
    [503, 'upstream_error', true],
  ];
  for (const [status, code, temporary] of cases) {
    await withServer(
      () => json(status, { title: 'x', status, detail: 'upstream says no' }),
      async (client) => {
        const result = await client.callTool({
          name: 'get-pod',
          arguments: { id: 'pod1' },
        });
        assert.deepEqual(envelope(result), {
          code,
          message: envelope(result).message,
          temporary,
          upstream_status: status,
        });
        assert.doesNotMatch(envelope(result).message, /upstream says no/);
      }
    );
  }
});

test('an upstream 400 is request_rejected unless it carries field errors', async () => {
  for (const [body, code] of [
    [
      { title: 'Bad', status: 400, detail: 'no instances available' },
      'request_rejected',
    ],
    [
      {
        title: 'Bad',
        status: 400,
        detail: 'x',
        errors: ['imageName is required'],
      },
      'invalid_arguments',
    ],
  ] as const) {
    await withServer(
      () => json(400, body),
      async (client) => {
        const result = await client.callTool({
          name: 'get-pod',
          arguments: { id: 'pod1' },
        });
        assert.equal(envelope(result).code, code);
        assert.equal(envelope(result).details, undefined);
        assert.doesNotMatch(
          JSON.stringify(envelope(result)),
          /imageName|instances/
        );
      }
    );
  }
});

test('429 carries retry_after_ms from Retry-After on every plane', async () => {
  const calls = [
    { name: 'get-pod', arguments: { id: 'pod1' } }, // REST
    { name: 'list-hub-repos', arguments: {} }, // GraphQL
    { name: 'endpoint-health', arguments: { endpointId: 'ep' } }, // runtime
    { name: 'stream-pod-logs', arguments: { podId: 'pod1' } }, // SSE
  ];
  for (const call of calls) {
    await withServer(
      () => json(429, { error: 'slow down' }, { 'retry-after': '7' }),
      async (client) => {
        const result = await client.callTool(call);
        assert.deepEqual(
          envelope(result),
          {
            code: 'rate_limited',
            message: 'Rate limited by the Runpod API.',
            temporary: true,
            retry_after_ms: 7000,
            upstream_status: 429,
          },
          call.name
        );
        // The legacy hint still states the wait in prose.
        assert.match(JSON.stringify(legacy(result)), /7s/);
      }
    );
    await withServer(
      () => json(429, { error: 'slow down' }, { 'retry-after': 'soon' }),
      async (client) => {
        const result = await client.callTool(call);
        assert.equal(envelope(result).code, 'rate_limited', call.name);
        assert.equal(envelope(result).retry_after_ms, undefined, call.name);
      }
    );
  }
});

test('rateLimitWaitSeconds matches the hint: longest usable wait, floors kept', () => {
  assert.equal(rateLimitWaitSeconds(null, '7'), 7);
  assert.equal(
    rateLimitWaitSeconds('"minute";r=0;t=12, "hour";r=0;t=1812', '7'),
    1812
  );
  // Another exhausted window with no reset: the hint says "at least", and the
  // number is still the floor.
  assert.equal(rateLimitWaitSeconds('"minute";r=0;t=12, "day";r=0', null), 12);
  assert.equal(rateLimitWaitSeconds(null, '0'), null);
  assert.equal(
    rateLimitWaitSeconds(null, 'Wed, 21 Oct 2026 07:28:00 GMT'),
    null
  );
  assert.equal(rateLimitWaitSeconds(null, String(8 * 86400)), null);
  assert.equal(rateLimitWaitSeconds(null, null), null);
});

test('a non-idempotent write that fails ambiguously is outcome_unknown', async () => {
  for (const status of [500, 502, 408]) {
    await withServer(
      () => json(status, { title: 'x', status, detail: 'boom' }),
      async (client) => {
        const result = await client.callTool({
          name: 'create-pod',
          arguments: { body: { imageName: 'x' } },
        });
        const env = envelope(result);
        assert.equal(env.code, 'outcome_unknown', String(status));
        assert.equal(env.temporary, false);
        assert.match(env.recovery ?? '', /get- or list-/);
        assert.equal(legacy(result).code, 'outcome_unknown');
      }
    );
  }
  // Known never to have left: safe to repeat.
  await withServer(
    () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }),
      });
    },
    async (client) => {
      const result = await client.callTool({
        name: 'create-pod',
        arguments: { body: { imageName: 'x' } },
      });
      assert.deepEqual(envelope(result), {
        code: 'upstream_error',
        message: 'The Runpod API failed to complete the request.',
        temporary: true,
      });
    }
  );
  // A certificate failure never left either, but repeating cannot pass it.
  await withServer(
    () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('cert'), {
          code: 'CERT_HAS_EXPIRED',
        }),
      });
    },
    async (client) => {
      const result = await client.callTool({
        name: 'get-pod',
        arguments: { id: 'pod1' },
      });
      assert.equal(envelope(result).temporary, false);
    }
  );
});

test('deploy-hub-repo: a failed catalog read is repeatable, not outcome_unknown', async () => {
  await withServer(
    () => json(502, { error: 'bad gateway' }),
    async (client, requests) => {
      const result = await client.callTool({
        name: 'deploy-hub-repo',
        arguments: { repo: 'owner/name' },
      });
      const env = envelope(result);
      assert.equal(env.code, 'upstream_error');
      assert.equal(env.temporary, true);
      assert.equal(requests.length, 1, 'the mutation must not be sent');
      // The legacy hint follows the same evidence.
      assert.notEqual(legacy(result).code, 'outcome_unknown');
    }
  );
});

test('local rejections carry codes and safe details, with no upstream call', async () => {
  await withServer(
    () => json(200, {}),
    async (client, requests) => {
      const missing = envelope(
        await client.callTool({ name: 'get-pod', arguments: {} })
      );
      assert.deepEqual(missing, {
        code: 'invalid_arguments',
        message: missing.message,
        temporary: false,
        details: { fields: [{ path: 'id', keyword: 'required' }] },
      });

      const unknownArg = envelope(
        await client.callTool({
          name: 'get-pod',
          arguments: { id: 'pod1', ['x'.repeat(100)]: 'SECRET-VALUE' },
        })
      );
      assert.equal(unknownArg.code, 'invalid_arguments');
      assert.deepEqual(unknownArg.details?.fields, [
        { path: `${'x'.repeat(64)}…`, keyword: 'additionalProperties' },
      ]);
      assert.doesNotMatch(JSON.stringify(unknownArg), /SECRET-VALUE/);

      const unknownTool = envelope(
        await client.callTool({ name: 'get-pods', arguments: {} })
      );
      assert.equal(unknownTool.code, 'unknown_tool');
      assert.ok(unknownTool.details?.suggestions?.includes('get-pod'));
      assert.ok((unknownTool.details?.suggestions?.length ?? 0) <= 5);
      assert.match(unknownTool.recovery ?? '', /name this server lists/);

      const describeMiss = envelope(
        await client.callTool({
          name: 'describe-tool',
          arguments: { name: 'creat-pod' },
        })
      );
      assert.equal(describeMiss.code, 'unknown_tool');
      assert.ok(describeMiss.details?.suggestions?.includes('create-pod'));

      const cursor = envelope(
        await client.callTool({
          name: 'list-pods',
          arguments: { cursor: 'not-a-cursor' },
        })
      );
      assert.equal(cursor.code, 'invalid_cursor');
      assert.match(cursor.recovery ?? '', /omit cursor/);

      const badBody = envelope(
        await client.callTool({
          name: 'create-pod',
          arguments: { body: '{not json' },
        })
      );
      assert.equal(badBody.code, 'invalid_arguments');

      assert.equal(requests.length, 0);
    }
  );
});

test('enforce mode: schema violations carry field paths without caller-chosen keys', async () => {
  const previous = process.env.MCP_SCHEMA_VALIDATION;
  process.env.MCP_SCHEMA_VALIDATION = 'enforce';
  try {
    await withServer(
      () => json(200, {}),
      async (client, requests) => {
        const result = await client.callTool({
          name: 'create-pod',
          arguments: {
            body: {
              name: 'p',
              image: 5,
              env: { SECRET_KEY_NAME: 7 },
              NESTED_UNKNOWN_KEY: { deeper: 'SECRET-VALUE' },
            },
          },
        });
        const env = envelope(result);
        assert.equal(env.code, 'invalid_arguments');
        const text = JSON.stringify(env);
        for (const leak of [
          'SECRET_KEY_NAME',
          'NESTED_UNKNOWN_KEY',
          'deeper',
          'SECRET-VALUE',
        ])
          assert.doesNotMatch(text, new RegExp(leak), leak);
        assert.ok(
          env.details?.fields?.some((f) => f.path === 'body.image'),
          text
        );
        assert.ok(
          (env.details?.fields ?? []).every((f) =>
            Object.keys(f).every((k) =>
              ['path', 'keyword', 'allowed'].includes(k)
            )
          )
        );
        assert.equal(requests.length, 0);
      }
    );
  } finally {
    if (previous === undefined) delete process.env.MCP_SCHEMA_VALIDATION;
    else process.env.MCP_SCHEMA_VALIDATION = previous;
  }
});

test('shadow mode: the same violation still goes out and succeeds', async () => {
  const previous = process.env.MCP_SCHEMA_VALIDATION;
  delete process.env.MCP_SCHEMA_VALIDATION;
  try {
    await withServer(
      () => json(200, { id: 'pod1' }),
      async (client, requests) => {
        const result = await client.callTool({
          name: 'create-pod',
          arguments: { body: { imageName: 5 } },
        });
        assert.notEqual(result.isError, true);
        assert.equal(result.structuredContent, undefined);
        assert.equal(requests.length, 1);
      }
    );
  } finally {
    if (previous !== undefined) process.env.MCP_SCHEMA_VALIDATION = previous;
  }
});

test('the local limiter: quota denial vs not-found loop', async () => {
  await withServer(
    () => json(200, {}),
    async (client) => {
      assert.deepEqual(
        envelope(
          await client.callTool({ name: 'get-pod', arguments: { id: 'p' } })
        ),
        {
          code: 'rate_limited',
          message: 'Rate limited by this MCP server.',
          temporary: true,
          retry_after_ms: 30000,
        }
      );
    },
    { rateLimiter: async () => ({ allowed: false, retryAfterS: 30 }) }
  );
  await withServer(
    () => json(200, {}),
    async (client) => {
      const env = envelope(
        await client.callTool({ name: 'get-pod', arguments: { id: 'p' } })
      );
      assert.equal(env.code, 'lookup_loop_blocked');
      assert.equal(env.temporary, false);
      assert.equal(env.retry_after_ms, undefined);
    },
    {
      rateLimiter: async () => ({
        allowed: false,
        retryAfterS: 30,
        reason: 'not_found_loop',
      }),
    }
  );
});

test('stream-job: a 429 before any chunk is repeatable; after chunks it is not', async () => {
  const tooMany = () =>
    new HttpError(
      'Runpod runtime API error (429)',
      429,
      {},
      {
        upstream: true,
        meta: { retryAfterMs: 7000 },
      }
    );
  const first = await runTool(async () => {
    await collectJobStream({
      poll: async () => {
        throw tooMany();
      },
      budgetMs: 10_000,
      holdMs: 0,
      pollIntervalMs: 0,
    });
    throw new Error('unreachable');
  });
  assert.deepEqual(toErrorEnvelope(first, 'stream-job', false), {
    code: 'rate_limited',
    message: 'Rate limited by the Runpod API.',
    temporary: true,
    retry_after_ms: 7000,
    upstream_status: 429,
  });

  let polls = 0;
  const later = await runTool(async () => {
    await collectJobStream({
      poll: async () => {
        if (polls++ === 0)
          return { status: 'IN_PROGRESS', stream: [{ output: 'a' }] };
        throw tooMany();
      },
      budgetMs: 10_000,
      holdMs: 0,
      pollIntervalMs: 0,
    });
    throw new Error('unreachable');
  });
  const env = toErrorEnvelope(later, 'stream-job', false);
  assert.equal(env.code, 'rate_limited');
  assert.equal(env.temporary, false);
  assert.equal(env.retry_after_ms, undefined);
  assert.deepEqual(env.details, { partial_output: true });
  assert.match(env.recovery ?? '', /cannot be fetched again/);
  // The chunks stay in the legacy payload.
  assert.deepEqual(
    (later.payload as { detail: { stream: unknown[] } }).detail.stream,
    [{ output: 'a' }]
  );
});

test('GraphQL resolver codes map by meaning, not by the synthetic status', async () => {
  const cases: Array<[string, string, boolean]> = [
    ['UNAUTHENTICATED', 'unauthenticated', false],
    ['FORBIDDEN', 'forbidden', false],
    ['BAD_USER_INPUT', 'invalid_arguments', false],
    ['RUNPOD', 'request_rejected', false],
    ['GRAPHQL_VALIDATION_FAILED', 'upstream_error', false],
    ['INTERNAL_SERVER_ERROR', 'upstream_error', true],
  ];
  for (const [gqlCode, code, temporary] of cases) {
    await withServer(
      () =>
        json(200, {
          errors: [
            { message: 'SECRET-MESSAGE', extensions: { code: gqlCode } },
          ],
        }),
      async (client) => {
        const env = envelope(
          await client.callTool({ name: 'list-hub-repos', arguments: {} })
        );
        assert.equal(env.code, code, gqlCode);
        assert.equal(env.temporary, temporary, gqlCode);
        assert.equal(
          env.upstream_status,
          undefined,
          'a 200 is not an upstream failure status'
        );
        assert.doesNotMatch(JSON.stringify(env), /SECRET-MESSAGE/);
      }
    );
  }
});

test('a successful call carries no structuredContent', async () => {
  await withServer(
    () => json(200, { id: 'pod1' }),
    async (client) => {
      const result = await client.callTool({
        name: 'get-pod',
        arguments: { id: 'pod1' },
      });
      assert.notEqual(result.isError, true);
      assert.equal(result.structuredContent, undefined);
    }
  );
});
