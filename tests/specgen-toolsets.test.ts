import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { handleMcpRequest } from '#src/http';
import { createToolContext } from '#src/specgen/context';
import { createSpecgenServer } from '#src/specgen/server';
import { parseToolsets, TOOLSETS } from '#src/specgen/toolsets';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';

test('local configuration selects named groups and refuses invalid values', () => {
  assert.equal(parseToolsets(undefined), undefined);
  assert.deepEqual(parseToolsets('pods, storage,pods'), ['pods', 'storage']);
  for (const value of ['', 'pods,', 'pods,unknown', '__proto__']) {
    assert.throws(() => parseToolsets(value), /RUNPOD_MCP_TOOLSETS/);
  }
});

function resultText(result: unknown): string {
  const content = CallToolResultSchema.parse(result).content[0];
  assert.equal(content?.type, 'text');
  return content.text;
}

test('tool groups share one list for discovery, descriptions, and calls', async (t) => {
  const server = createSpecgenServer(createToolContext(), 'test', {
    toolsets: ['pods', 'storage'],
  });
  const client = new Client({ name: 'test-client', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(st);
  await client.connect(ct);

  const { tools } = await client.listTools();
  assert.deepEqual(
    new Set(tools.map(({ name }) => name)),
    new Set(['describe-tool', ...TOOLSETS.pods, ...TOOLSETS.storage])
  );
  assert.equal(
    tools.find(({ name }) => name === 'delete-pod')?.annotations
      ?.destructiveHint,
    true
  );
  const podSchema = await client.callTool({
    name: 'describe-tool',
    arguments: { name: 'create-pod' },
  });
  assert.equal(podSchema.isError, false);
  assert.ok(JSON.parse(resultText(podSchema)).inputSchema.properties.body);

  const missingPodId = await client.callTool({ name: 'delete-pod' });
  assert.equal(missingPodId.isError, true);
  assert.match(resultText(missingPodId), /Missing required argument: id/);

  const unavailable = await client.callTool({ name: 'list-endpoints' });
  assert.equal(unavailable.isError, true);
  assert.match(resultText(unavailable), /unknown tool list-endpoints/i);
  const unavailableSchema = await client.callTool({
    name: 'describe-tool',
    arguments: { name: 'list-endpoints' },
  });
  assert.equal(unavailableSchema.isError, true);
  assert.match(resultText(unavailableSchema), /No tool named list-endpoints/);
});

test('HTTP selects a tool group on every request and serves its OAuth metadata', async (t) => {
  const listener = createServer((req, res) => {
    void handleMcpRequest(req, res, {
      verifyCredential: async () => ({ status: 'valid' }),
    }).catch((error: unknown) => res.destroy(error as Error));
  });
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  t.after(
    () => new Promise<void>((resolve) => listener.close(() => resolve()))
  );

  const baseUrl = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;
  const headers = {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
    'x-forwarded-proto': 'http',
  };
  const send = (
    path: string,
    method: string,
    params: object,
    authenticated = true
  ) =>
    fetch(baseUrl + path, {
      method: 'POST',
      headers: authenticated
        ? { ...headers, authorization: 'Bearer rpa_toolset_test' }
        : headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });

  const pods = '/toolsets/pods';
  const anonymous = await send(pods, 'tools/list', {}, false);
  assert.equal(anonymous.status, 401);
  const metadataUrl = `${baseUrl}/.well-known/oauth-protected-resource${pods}`;
  assert.ok(anonymous.headers.get('www-authenticate')?.includes(metadataUrl));
  await anonymous.json();
  const metadata = await fetch(metadataUrl, {
    headers: { 'x-forwarded-proto': 'http' },
  });
  assert.equal(metadata.status, 200);
  assert.deepEqual(await metadata.json(), {
    resource: baseUrl + pods,
    authorization_servers: [baseUrl],
    bearer_methods_supported: ['header'],
    resource_name: 'Runpod MCP server',
  });

  const init = await send(pods, 'initialize', {
    protocolVersion: '2025-03-26',
    clientInfo: { name: 'Visual Studio Code', version: '1' },
    capabilities: {},
  });
  assert.equal(init.status, 200);
  await init.json();

  for (const name of ['pods', 'serverless', 'storage'] as const) {
    const reply = await send(`/toolsets/${name}`, 'tools/list', {});
    assert.equal(reply.status, 200);
    const { result } = await reply.json();
    assert.deepEqual(
      new Set(result.tools.map((tool: { name: string }) => tool.name)),
      new Set(['describe-tool', ...TOOLSETS[name]])
    );
  }

  const fallback = await send('/', 'tools/list', {});
  const { result: full } = await fallback.json();
  assert.ok(full.tools.length > TOOLSETS.pods.length + 1);

  const excluded = await send(pods, 'tools/call', { name: 'list-endpoints' });
  const { result: blocked } = await excluded.json();
  assert.equal(blocked.isError, true);
  assert.match(resultText(blocked), /unknown tool list-endpoints/i);

  for (const path of ['/toolsets', '/toolsets/unknown', '/toolsets/pods/']) {
    const unknown = await send(path, 'tools/list', {});
    assert.equal(unknown.status, 404);
    await unknown.json();
  }
});
