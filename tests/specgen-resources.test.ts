// The plugin guides served as MCP resources: list, read, unknown-uri error, and
// the instructions briefing that steers agents to the runpod-mcp playbook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createSpecgenServer, SERVER_INSTRUCTIONS } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { guideResources } from '#src/specgen/tools/knowledge';

async function connect() {
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'rpa_test' }),
    'test'
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  return client;
}

const JOURNEYS = [
  'runpod-mcp',
  'runpod-discovery',
  'runpod-lifecycle-crud',
  'runpod-serverless-deploy',
  'runpod-pod-deploy',
  'runpod-pod-doctor',
  'runpod-endpoint-ops',
  'runpod-cost-audit',
];

test('lists only the plugin guides, the journey playbooks among them', async () => {
  const client = await connect();
  const { resources } = await client.listResources();
  assert.equal(resources.length, guideResources.length);
  assert.ok(resources.every((r) => r.uri.startsWith('runpod://guides/')));
  for (const id of JOURNEYS) {
    const guide = resources.find((r) => r.uri === `runpod://guides/${id}`);
    assert.ok(guide, `${id} guide present`);
    assert.equal(guide.mimeType, 'text/markdown');
  }
  await client.close();
});

test('reads a journey guide body verbatim', async () => {
  const client = await connect();
  const uri = 'runpod://guides/runpod-pod-doctor';
  const res = await client.readResource({ uri });
  const text = (res.contents[0] as { text: string }).text;
  assert.equal(text, guideResources.find((g) => g.uri === uri)!.text);
  assert.match(text, /Pod doctor/);
  await client.close();
});

// The journeys were renamed to runpod-<name> (runpod-mcp already had the
// prefix). The bundle's aliases keep each old id (pod-doctor) resolving to the
// renamed guide; old ids are not listed.
test('an old journey URI reads the renamed guide', async () => {
  const client = await connect();
  for (const id of JOURNEYS.filter((journey) => journey !== 'runpod-mcp')) {
    const from = id.replace(/^runpod-/, '');
    const res = await client.readResource({ uri: `runpod://guides/${from}` });
    const content = res.contents[0] as { uri: string; text: string };
    assert.equal(content.uri, `runpod://guides/${id}`, from);
    assert.equal(
      content.text,
      guideResources.find((g) => g.uri === content.uri)!.text
    );
  }
  await client.close();
});

test('unknown resource errors and points at list-guides', async () => {
  const client = await connect();
  await assert.rejects(
    () => client.readResource({ uri: 'runpod://skills/runpod' }),
    /list-guides/
  );
  await client.close();
});

test('instructions direct agents to the runpod-mcp playbook before acting', () => {
  assert.match(SERVER_INSTRUCTIONS, /READ BEFORE ACTING/);
  assert.match(SERVER_INSTRUCTIONS, /read-guide runpod-mcp/);
  assert.match(SERVER_INSTRUCTIONS, /plugin's runpod-mcp skill/);
  assert.doesNotMatch(SERVER_INSTRUCTIONS, /runpod:\/\/skills\//);
});

// Clients cut long instructions short (Claude Code kept about 4,500 characters
// when this was written). An agent that never saw the base URL guessed an old
// one, blamed the user's API key and asked for a new key three times, so the
// URLs and the key check must come first.
test('instructions state the API base URLs and the key check before any client cuts them off', () => {
  const kept = SERVER_INSTRUCTIONS.slice(0, 2000);
  for (const text of [
    'https://api.runpod.io/v2 ',
    'https://api.runpod.ai/v2/{endpointId}/run',
    'Authorization: Bearer',
    'https://rest.runpod.io/v1 is retired',
    'GET https://api.runpod.io/v2/account',
    '200 or 403 means the key works',
  ])
    assert.ok(kept.includes(text), `missing from the first 2,000: ${text}`);
});

// The plugin recommendation is worth pinning: a silent drop would leave agents
// with no way to learn the runpodctl/flash/golden-path lanes this server's
// resources deliberately omit. It names the repo rather than an install command
// on purpose — the command differs per client and the README there is current.
test('instructions point unequipped agents at the official plugin', () => {
  assert.match(SERVER_INSTRUCTIONS, /OFFICIAL RUNPOD PLUGIN/);
  assert.match(
    SERVER_INSTRUCTIONS,
    /github\.com\/runpod\/runpod-plugins-official/
  );
  assert.doesNotMatch(SERVER_INSTRUCTIONS, /plugin marketplace add/);
  // And that the precedence runs the right way: the server owns its own tool
  // surface even when the plugin's (necessarily lagging) tool list disagrees.
  assert.match(SERVER_INSTRUCTIONS, /source of truth for its OWN tool surface/);
});

// A client caches tools/list at connect, so a release or an alias move leaves it
// validating against a schema the server no longer serves. One production
// report burned a session retrying flat v1 arguments at a body-shaped
// create-pod. The briefing has to name refresh as the recovery, because
// retrying the same shape never converges.
test('instructions name refreshing the tool list as the fix for a shape rejection', () => {
  assert.match(SERVER_INSTRUCTIONS, /snapshot from when you connected/);
  assert.match(SERVER_INSTRUCTIONS, /refresh the tool list/);
});

// Instructions only arrive at initialize, which the client sends on connect, so
// an agent holding stale ones needs to be told that reconnecting is the refresh.
test('instructions name reconnecting as the way to get current instructions', () => {
  assert.match(SERVER_INSTRUCTIONS, /re-runs initialize/);
  assert.match(SERVER_INSTRUCTIONS, /current instructions/);
});

// A request to create something is not the go to spend: every billable create,
// not only a cluster, waits for the user's go, and a changed price needs a new
// one. Each case lists the words its sentence must contain, in any order, so
// the rule can be reworded without breaking the test.
test('instructions have every billable create wait for the user', () => {
  const rule = SERVER_INSTRUCTIONS.split('\n\n').find((paragraph) =>
    /every billable create/i.test(paragraph)
  );
  assert.ok(rule, 'no paragraph has the billable create rule');
  const sentences = rule
    .split(/(?<=\.)\s+/)
    .map((sentence) => new Set(sentence.toLowerCase().match(/[a-z']+/g)));
  const cases = {
    'a go in this conversation': ['only', 'after', 'go', 'conversation'],
    'a new go for a new price': ['price', 'changes', 'wait', 'new', 'go'],
    'nobody to reply, no cluster': ['nobody', 'output', 'never', 'cluster'],
    'a list of what was created': ['list', 'created'],
  };
  for (const [name, words] of Object.entries(cases))
    assert.ok(
      sentences.some((sentence) => words.every((word) => sentence.has(word))),
      name
    );
});

test('every journey the instructions route to is a served guide', () => {
  const routed = [
    ...SERVER_INSTRUCTIONS.matchAll(/\bread(?:s|-guide)? (runpod-[a-z-]+)/g),
  ].map((match) => match[1]);
  assert.ok(routed.length >= 4, routed.join(', '));
  for (const id of routed) {
    assert.ok(
      guideResources.some((g) => g.uri === `runpod://guides/${id}`),
      id
    );
  }
});
