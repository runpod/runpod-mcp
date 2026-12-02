// Recovery hints that depend on whether a failed call could have had an
// effect, and the hint for a tool name the server does not serve.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createSpecgenServer } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

async function callWith(
  respond: () => Response,
  call: { name: string; arguments: Record<string, unknown> }
) {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (async () => {
    requests++;
    return respond();
  }) as typeof fetch;
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'fake', sdkRetry: false }),
    'test'
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([server.connect(st), client.connect(ct)]);
    const result = await client.callTool(call);
    assert.equal(result.isError, true);
    const body = JSON.parse(
      (result.content as Array<{ text: string }>)[0].text
    );
    return { body, requests };
  } finally {
    await client.close();
    await server.close();
    globalThis.fetch = original;
  }
}

const POD = { name: 'p', image: 'img', gpu: { id: 'NVIDIA GeForce RTX 4090' } };

test('a 408 on a non-idempotent write is reported as possibly applied, like a 5xx', async () => {
  for (const status of [408, 502]) {
    const { body } = await callWith(
      () => json(status, { title: 'x', status, detail: 'timeout' }),
      { name: 'create-pod', arguments: { body: POD } }
    );
    assert.equal(body.code, 'outcome_unknown', String(status));
    assert.match(body.hint, /Do not submit it again yet/);
  }
});

test('a 408 on an idempotent read keeps the ordinary hint', async () => {
  const { body } = await callWith(
    () => json(408, { title: 'x', status: 408, detail: 'timeout' }),
    { name: 'get-pod', arguments: { id: 'pod1' } }
  );
  assert.notEqual(body.code, 'outcome_unknown');
});

test('deploy-hub-repo: a failed catalog read is not reported as a possibly-applied deploy', async () => {
  const { body, requests } = await callWith(
    () => json(502, { error: 'bad gateway' }),
    { name: 'deploy-hub-repo', arguments: { repo: 'owner/name' } }
  );
  assert.equal(requests, 1, 'only the catalog read; no mutation sent');
  assert.notEqual(body.code, 'outcome_unknown');
  assert.match(body.hint, /retry once/);
});

test('deploy-hub-repo: a dropped connection on the catalog read is safe to retry', async () => {
  const { body, requests } = await callWith(
    () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('socket hang up'), {
          code: 'ECONNRESET',
        }),
      });
    },
    { name: 'deploy-hub-repo', arguments: { repo: 'owner/name' } }
  );
  assert.equal(requests, 1, 'only the catalog read; no mutation sent');
  assert.notEqual(body.code, 'outcome_unknown');
  assert.doesNotMatch(body.hint, /may have been applied/);
  assert.match(body.hint, /retry once/);
});

test('an unknown tool gets name suggestions, not resource-id advice', async () => {
  const { body, requests } = await callWith(() => json(200, {}), {
    name: 'get-pods',
    arguments: {},
  });
  assert.equal(requests, 0);
  assert.ok(body.suggestions.includes('get-pod'), JSON.stringify(body));
  assert.match(body.hint, /no tool by that name/);
  assert.doesNotMatch(body.hint, /No such resource/);
});
