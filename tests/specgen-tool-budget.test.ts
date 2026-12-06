// A host caps how many tools one model can hold (VS Code: 128 for the whole
// session, built-ins and every server included) and silently drops the rest.
// The budget keeps the tools a Runpod task needs first and moves the rest
// behind find-tools and call-tool, so a capped host loses listing slots, never
// capability.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createSpecgenServer, curatedTools } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { generatedTools } from '#src/specgen/generated/tools.gen';
import { DESCRIBE_TOOL_NAME } from '#src/specgen/on-demand';
import { CALL_TOOL_NAME, FIND_TOOLS_NAME } from '#src/specgen/tools/bridge';
import {
  applyToolBudget,
  BRIDGE_TOOL_NAMES,
  CAPPED_HOST_TOOL_BUDGET,
  CORE_TOOL_NAMES,
  resolveToolBudget,
} from '#src/specgen/tool-budget';

async function connect(
  opts?: Parameters<typeof createSpecgenServer>[2],
  clientName = 'test'
) {
  const server = createSpecgenServer(createToolContext(), 'test', opts);
  const client = new Client({ name: clientName, version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  return client;
}

const payloadOf = (result: unknown) => {
  const { content } = result as { content?: { text?: string }[] };
  return JSON.parse(content?.[0]?.text ?? 'null');
};

const textOf = (result: unknown) =>
  (result as { content?: { text?: string }[] }).content?.[0]?.text ?? '';

// Every name in the core order must be a tool this server serves, or a typo
// silently shortens the surface. The size is the VS Code budget less the
// bridge, so a capped host lists the whole core order.
test('the core order names served tools and fits the capped budget', () => {
  const served = new Set([
    ...curatedTools.map((tool) => tool.name),
    ...generatedTools.map((tool) => tool.name),
    DESCRIBE_TOOL_NAME,
  ]);
  const unknown = CORE_TOOL_NAMES.filter((name) => !served.has(name));
  assert.deepEqual(unknown, [], 'core names that are not served tools');
  assert.equal(new Set(CORE_TOOL_NAMES).size, CORE_TOOL_NAMES.length);
  assert.equal(
    CORE_TOOL_NAMES.length + BRIDGE_TOOL_NAMES.length,
    CAPPED_HOST_TOOL_BUDGET
  );
});

test('applyToolBudget lists everything when there is no budget or it fits', () => {
  const tools = CORE_TOOL_NAMES.slice(0, 5).map((name) => ({ name }));
  assert.deepEqual(applyToolBudget(tools, undefined), {
    listed: tools,
    hidden: [],
    bridge: false,
  });
  assert.deepEqual(applyToolBudget(tools, tools.length), {
    listed: tools,
    hidden: [],
    bridge: false,
  });
});

test('applyToolBudget keeps the core prefix and hides the rest', () => {
  const tools = [
    'unlisted-first',
    'list-pods',
    'unlisted-two',
    'create-pod',
    'unlisted-three',
    'get-pod',
  ].map((name) => ({ name }));
  const { listed, hidden, bridge } = applyToolBudget(tools, 4);
  // 4 minus the two bridge slots is 2 listed: the core ones, in core order,
  // whatever order the surface arrived in.
  assert.equal(bridge, true);
  assert.deepEqual(
    listed.map((tool) => tool.name),
    ['list-pods', 'get-pod']
  );
  assert.deepEqual(
    hidden.map((tool) => tool.name),
    ['create-pod', 'unlisted-first', 'unlisted-two', 'unlisted-three']
  );
});

test('applyToolBudget pays for the bridge out of the smallest budgets', () => {
  const tools = [{ name: 'list-pods' }, { name: 'get-pod' }];
  const { listed, hidden, bridge } = applyToolBudget(tools, 1);
  assert.equal(bridge, true);
  assert.deepEqual(listed, []);
  assert.equal(hidden.length, 2);
});

test('resolveToolBudget prefers the explicit setting, then the env, then the host cap', () => {
  assert.equal(resolveToolBudget(12, 'Visual Studio Code', undefined), 12);
  assert.equal(resolveToolBudget(null, 'Visual Studio Code', '32'), undefined);
  assert.equal(resolveToolBudget(undefined, 'test', '32'), 32);
  // A client with no known cap keeps the full surface.
  assert.equal(resolveToolBudget(undefined, 'test', undefined), undefined);
  assert.equal(
    resolveToolBudget(undefined, 'Visual Studio Code', undefined),
    CAPPED_HOST_TOOL_BUDGET
  );
  assert.equal(
    resolveToolBudget(undefined, 'Visual Studio Code Copilot Chat', undefined),
    CAPPED_HOST_TOOL_BUDGET
  );
  // "off" turns even the host cap off; a value that is not a count is a typo,
  // and a typo must not hide tools.
  for (const value of ['off', 'full', '  ', 'lots'])
    assert.equal(
      resolveToolBudget(undefined, 'Visual Studio Code', value),
      undefined,
      value
    );
});

test('no budget: the full surface lists, and the bridge tools stay unlisted', async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  await client.close();
  assert.equal(tools.length, generatedTools.length + curatedTools.length + 1);
  for (const name of BRIDGE_TOOL_NAMES)
    assert.ok(!tools.some((tool) => tool.name === name), `${name} is listed`);
});

test('a budget bounds tools/list, keeps the core, and lists the bridge', async () => {
  const client = await connect({ toolBudget: 20 });
  const { tools } = await client.listTools();
  await client.close();
  assert.equal(tools.length, 20);
  const names = tools.map((tool) => tool.name);
  for (const name of [...BRIDGE_TOOL_NAMES, DESCRIBE_TOOL_NAME, 'list-pods'])
    assert.ok(names.includes(name), `${name} is missing`);
  // The first 18 core names fit; anything after them is found, not listed.
  for (const name of CORE_TOOL_NAMES.slice(18))
    assert.ok(!names.includes(name), `${name} should not be listed`);
  for (const name of ['list-audit-logs', 'create-secret'])
    assert.ok(!names.includes(name), `${name} should not be listed`);
});

test('a VS Code client is bounded without any configuration', async () => {
  const client = await connect(undefined, 'Visual Studio Code');
  const { tools } = await client.listTools();
  await client.close();
  assert.equal(tools.length, CAPPED_HOST_TOOL_BUDGET);
  assert.ok(tools.some((tool) => tool.name === CALL_TOOL_NAME));
});

test('an unlisted tool is still callable and describable', async () => {
  const client = await connect({ toolBudget: 12 });
  const described = payloadOf(
    await client.callTool({
      name: DESCRIBE_TOOL_NAME,
      arguments: { name: 'list-audit-logs' },
    })
  );
  assert.deepEqual(
    described.inputSchema,
    generatedTools.find((tool) => tool.name === 'list-audit-logs')!.inputSchema
  );
  // No API key here: reaching the API at all is the proof dispatch took it.
  const direct = await client.callTool({
    name: 'list-audit-logs',
    arguments: {},
  });
  assert.equal(direct.isError, true);
  assert.match(textOf(direct), /API key/i);
  await client.close();
});

test('find-tools finds a hidden tool by a word of its name', async () => {
  const client = await connect({ toolBudget: 12 });
  const found = payloadOf(
    await client.callTool({
      name: FIND_TOOLS_NAME,
      arguments: { query: 'audit' },
    })
  );
  assert.ok(
    found.matches.some(
      (match: { name: string }) => match.name === 'list-audit-logs'
    ),
    JSON.stringify(found)
  );
  assert.match(found.hint, new RegExp(DESCRIBE_TOOL_NAME));

  const nothing = payloadOf(
    await client.callTool({
      name: FIND_TOOLS_NAME,
      arguments: { query: 'quuxly' },
    })
  );
  assert.deepEqual(nothing.matches, []);
  assert.match(nothing.hint, /No tool matched/);
  await client.close();
});

test('call-tool relays a hidden tool and refuses to run itself', async () => {
  const client = await connect({ toolBudget: 12 });
  const relayed = await client.callTool({
    name: CALL_TOOL_NAME,
    arguments: { name: 'list-audit-logs', arguments: {} },
  });
  assert.equal(relayed.isError, true);
  assert.match(textOf(relayed), /API key/i);
  assert.doesNotMatch(textOf(relayed), /unknown tool/i);

  const loop = await client.callTool({
    name: CALL_TOOL_NAME,
    arguments: { name: CALL_TOOL_NAME },
  });
  assert.equal(loop.isError, true);
  assert.match(textOf(loop), /cannot run itself/);
  await client.close();
});

test('call-tool reports an unknown name with suggestions, not a crash', async () => {
  const client = await connect({ toolBudget: 12 });
  const result = await client.callTool({
    name: CALL_TOOL_NAME,
    arguments: { name: 'list-podz' },
  });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /unknown tool/);
  await client.close();
});

test('the initialize briefing says a hidden tool is findable, not missing', async () => {
  const client = await connect({ toolBudget: 12 });
  const instructions = client.getInstructions() ?? '';
  await client.close();
  assert.match(instructions, /find-tools/);
  assert.match(instructions, /call-tool/);
  assert.match(
    instructions,
    /Look a tool up before reporting a capability as unavailable/
  );
});

test("call-tool validates the named tool's arguments", async () => {
  const client = await connect({ toolBudget: 12 });
  const result = await client.callTool({
    name: CALL_TOOL_NAME,
    arguments: { name: 'create-pod' },
  });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /Missing required argument: body/);
  await client.close();
});

test('the directory profile is never bounded: it lists full schemas', async () => {
  const client = await connect(
    { profile: 'directory', toolBudget: 12 },
    'Visual Studio Code'
  );
  const { tools } = await client.listTools();
  await client.close();
  assert.ok(tools.length > 12, `directory listed ${tools.length} tools`);
  assert.ok(
    !tools.some((tool) => BRIDGE_TOOL_NAMES.includes(tool.name as never))
  );
});
