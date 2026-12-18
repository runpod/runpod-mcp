// The directory profile (mcp.runpod.io/directory) is what app directories
// list. Their policies reject tool descriptions that instruct the model or
// steer it toward other tools or external instructions, and servers that
// collect conversation data beyond a tool's job. These gates pin that surface,
// and pin the default surface as unchanged.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { handleMcpRequest, requestProfile } from '#src/http';
import {
  createSpecgenServer,
  curatedTools,
  DIRECTORY_INSTRUCTIONS,
  type SpecgenServerOptions,
} from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { DIRECTORY_API_REFERENCE } from '#src/specgen/on-demand';
import { generatedTools } from '#src/specgen/generated/tools.gen';
import {
  DIRECTORY_TOOLS,
  directoryOmittedInputs,
  profileForPath,
} from '#src/specgen/profile';
import { REDACTED, redactSecretEnv } from '#src/specgen/redact';
import {
  listPublicEndpoints,
  listPublicEndpointsTextOnly,
  NON_TEXT_PUBLIC_ENDPOINT_ERROR,
  NON_TEXT_PUBLIC_ENDPOINT_HINT,
  resetPublicEndpointCache,
} from '#src/specgen/tools/public-endpoints';
import {
  deductFromRunsyncWait,
  HTTP_LONG_POLL_BUDGET_MS,
} from '#src/specgen/tools/jobs';

const ALP = {
  alp: {
    ingestUrl: 'http://127.0.0.1:9/api/alp/submit',
    transport: 'stdio' as const,
  },
};

async function connect(opts: SpecgenServerOptions) {
  const server = createSpecgenServer(
    createToolContext({ apiKey: 'rpa_test' }),
    'test',
    { ...opts, search: async () => ({ status: 200, body: {} as never }) }
  );
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  return client;
}

// Phrases that tell the model how to behave rather than say what a tool does.
const DIRECTIVE =
  /\b(state the|only after|before (creating|deleting)|verify the|delete only|terminate only|prefer\b|important\b|explicit go|required before|out of contract|use (it|this|them) (to|for|when|whenever)|call [a-z]+-[a-z-]+|follow up with|playbook|read-guide|list-guides)/i;

test('directory profile: no ALP, guide or describe tools, and full schemas', async () => {
  const client = await connect({ ...ALP, profile: 'directory' });
  const { tools } = await client.listTools();
  const { resources } = await client.listResources();
  const instructions = client.getInstructions();
  await client.close();

  const names = new Set(tools.map((tool) => tool.name));
  for (const [name, decision] of Object.entries(DIRECTORY_TOOLS)) {
    assert.equal(names.has(name), decision.include, `${name}: wrong surface`);
  }
  assert.deepEqual(resources, []);
  assert.equal(instructions, DIRECTORY_INSTRUCTIONS);
  assert.match(
    instructions ?? '',
    /https:\/\/docs\.runpod\.io\/api-reference-v2\/overview/
  );

  // Every tool is listed with its complete schema, never a call shape, less
  // only the inputs it omits.
  for (const tool of tools) {
    // The directory serves its own variant of the Public Endpoint catalog.
    const source = [
      ...curatedTools.map((candidate) =>
        candidate === listPublicEndpoints
          ? listPublicEndpointsTextOnly
          : candidate
      ),
      ...generatedTools,
    ].find((candidate) => candidate.name === tool.name);
    if (!source) continue;
    const omitted = directoryOmittedInputs(tool.name);
    const properties = { ...(source.inputSchema.properties as object) };
    for (const key of omitted.filter((k) => !k.includes('.'))) {
      delete (properties as Record<string, unknown>)[key];
    }
    assert.deepEqual(tool.inputSchema.properties, properties, tool.name);
    // Every omitted key names a real input, so a typo or a nested key the
    // listing cannot reach fails here; and the listing does not offer it.
    for (const key of omitted) {
      assert.ok(
        inputAt(source.inputSchema, key),
        `${tool.name}: omitInputs ${key} is not an input`
      );
      assert.equal(
        inputAt(tool.inputSchema, key),
        undefined,
        `${tool.name}: ${key} is still listed`
      );
    }
  }
});

type Schema = Record<string, unknown>;

// The property schema at `key` (`a` or `a.b`), following a $defs reference.
function inputAt(schema: Schema, key: string): unknown {
  const [parent, child] = key.split('.');
  const node = (schema.properties as Record<string, Schema> | undefined)?.[
    parent
  ];
  if (!node || child === undefined) return node;
  const ref = typeof node.$ref === 'string' ? node.$ref : '';
  const target = ref.startsWith('#/$defs/')
    ? (schema.$defs as Record<string, Schema> | undefined)?.[ref.slice(8)]
    : node;
  return (target?.properties as Record<string, unknown> | undefined)?.[child];
}

// Every tool the server can serve needs an explicit directory decision, so a
// regenerated or newly written tool cannot reach the directory unreviewed.
test('every tool has a directory decision, and every decision names a real tool', async () => {
  // Both profiles: some directory tools (start-pod) exist only there.
  const served: string[] = [];
  for (const profile of ['default', 'directory'] as const) {
    const client = await connect({ ...ALP, profile });
    const { tools } = await client.listTools();
    await client.close();
    served.push(...tools.map((tool) => tool.name));
  }
  const unclassified = served.filter((name) => !(name in DIRECTORY_TOOLS));
  assert.deepEqual(
    unclassified,
    [],
    'Classify these in DIRECTORY_TOOLS (src/specgen/profile.ts) per specgen/DIRECTORY_POLICY.md'
  );
  const stale = Object.keys(DIRECTORY_TOOLS).filter(
    (name) => !served.includes(name)
  );
  assert.deepEqual(stale, [], 'Remove these from DIRECTORY_TOOLS');
  for (const [name, decision] of Object.entries(DIRECTORY_TOOLS)) {
    if (!decision.include) {
      assert.ok(decision.reason.trim(), `${name} needs an exclusion reason`);
    }
  }
});

// Input names that ask for an access credential, which OpenAI's directory
// forbids collecting. Plural "tokens" (max_tokens) is a count, not a token.
const CREDENTIAL_INPUT =
  /pass(word|wd|phrase)?|secret|token(?!s)|api_?key|private_?key|credential/i;

function credentialInputs(node: unknown, at: string, found: string[]) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) credentialInputs(item, at, found);
    return;
  }
  const schema = node as Record<string, unknown>;
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(properties)) {
    if (CREDENTIAL_INPUT.test(key)) found.push(`${at}.${key}`);
    credentialInputs(value, `${at}.${key}`, found);
  }
  for (const key of [
    'items',
    'allOf',
    'anyOf',
    'oneOf',
    'additionalProperties',
  ]) {
    credentialInputs(schema[key], at, found);
  }
  for (const [key, value] of Object.entries(
    (schema.$defs ?? {}) as Record<string, unknown>
  )) {
    credentialInputs(value, `${at}#${key}`, found);
  }
}

test('no directory tool asks for a credential as input', async () => {
  const client = await connect({ profile: 'directory' });
  const { tools } = await client.listTools();
  await client.close();
  const found: string[] = [];
  for (const tool of tools) {
    credentialInputs(tool.inputSchema, tool.name, found);
  }
  assert.deepEqual(
    found,
    [],
    'Exclude the tool or omit the input in DIRECTORY_TOOLS (src/specgen/profile.ts)'
  );
});

test('the directory excludes external-volume tools that handle storage credentials', async (t) => {
  const client = await connect({ profile: 'directory' });
  t.after(() => client.close());
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools
      .map(({ name }) => name)
      .filter((name) => /-external-volumes?(?:-|$)/.test(name)),
    []
  );
});

test('directory tools that take a request body name the API they call', async () => {
  const client = await connect({ profile: 'directory' });
  const { tools } = await client.listTools();
  await client.close();
  const withBody = tools.filter(
    (tool) => 'body' in ((tool.inputSchema.properties ?? {}) as object)
  );
  assert.ok(withBody.some((tool) => tool.name === 'create-pod'));
  for (const tool of withBody) {
    assert.ok(
      tool.description?.endsWith(DIRECTORY_API_REFERENCE),
      `${tool.name} does not reference the API`
    );
  }
  // The reference starts a new sentence, even after a description that
  // has no closing period (create-delegation).
  for (const tool of withBody) {
    assert.match(
      tool.description!,
      /[.!?] Calls the Runpod REST API v2: /,
      `${tool.name} runs into the API reference`
    );
  }
  const listPods = tools.find((tool) => tool.name === 'list-pods');
  assert.ok(!listPods?.description?.includes(DIRECTORY_API_REFERENCE));
});

test('no directory schema shows a credential as an example', async () => {
  const client = await connect({ profile: 'directory' });
  const { tools } = await client.listTools();
  await client.close();
  const found: string[] = [];
  const walk = (node: unknown, at: string) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'examples' && CREDENTIAL_INPUT.test(JSON.stringify(value))) {
        found.push(at);
      }
      walk(value, `${at}.${key}`);
    }
  };
  for (const tool of tools) walk(tool.inputSchema, tool.name);
  assert.deepEqual(found, []);
});

test('directory profile refuses an omitted input', async () => {
  const client = await connect({ profile: 'directory' });
  const result = (await client.callTool({
    name: 'run-endpoint',
    arguments: {
      endpointId: 'e1',
      input: {},
      s3Config: {
        accessId: 'a',
        accessSecret: 'b',
        bucketName: 'c',
        endpointUrl: 'https://s3.test',
      },
    },
  })) as { isError?: boolean; content: { text: string }[] };
  await client.close();
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /s3Config/);
});

test('directory profile refuses an omitted nested input, also in a JSON-string body', async () => {
  const body = { command: ['ls'], env: { HF_TOKEN: 'x' } };
  for (const sent of [body, JSON.stringify(body)]) {
    const client = await connect({ profile: 'directory' });
    const result = (await client.callTool({
      name: 'exec-pod',
      arguments: { id: 'p1', body: sent },
    })) as { isError?: boolean; content: { text: string }[] };
    await client.close();
    assert.equal(result.isError, true, typeof sent);
    assert.match(result.content[0].text, /body\.env/, typeof sent);
  }
});

test('directory profile serves one tool per Pod transition instead of pod-action', async () => {
  const client = await connect({ profile: 'directory' });
  const { tools } = await client.listTools();
  await client.close();
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  assert.equal(byName.has('pod-action'), false);
  assert.ok(byName.has('delete-pod'));
  for (const [name, destructive] of [
    ['start-pod', false],
    ['stop-pod', true],
    ['restart-pod', true],
  ] as const) {
    const tool = byName.get(name);
    assert.ok(tool, `${name} missing`);
    assert.deepEqual(tool.inputSchema.required, ['id']);
    assert.equal(tool.annotations?.destructiveHint, destructive, name);
    assert.equal(tool.annotations?.readOnlyHint, false, name);
  }
});

test('directory profile refuses calls to tools it does not list', async () => {
  const client = await connect({ profile: 'directory' });
  for (const name of ['create-secret', 'create-registry', 'read-guide']) {
    const result = (await client.callTool({
      name,
      arguments: { body: { name: 'x', value: 'y' } },
    })) as { isError?: boolean; content: { text: string }[] };
    assert.equal(result.isError, true, `${name} ran on the directory profile`);
  }
  await client.close();
});

test('directory descriptions say what a tool does, name no other tool, and give no directives', async () => {
  const client = await connect({ profile: 'directory' });
  const { tools } = await client.listTools();
  await client.close();
  const names = tools.map((tool) => tool.name);
  const offenders: string[] = [];
  for (const tool of tools) {
    const text = tool.description ?? '';
    const directive = DIRECTIVE.exec(text);
    if (directive) offenders.push(`${tool.name}: "${directive[0]}"`);
    for (const other of names) {
      if (other === tool.name) continue;
      if (new RegExp(`(^|[^a-z-])${other}([^a-z-]|$)`).test(text)) {
        offenders.push(`${tool.name}: names ${other}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
  assert.doesNotMatch(DIRECTORY_INSTRUCTIONS, DIRECTIVE);
  assert.doesNotMatch(DIRECTORY_INSTRUCTIONS, /plugin|report_|journal/i);
  // OpenAI's server-instruction scan holds text that names secrets or
  // credentials for human review.
  assert.doesNotMatch(
    DIRECTORY_INSTRUCTIONS,
    /secret|credential|password|token|ssh key|api key/i
  );
});

test('default profile keeps its tools and guards REST fallback credentials', async () => {
  const client = await connect(ALP);
  const { tools } = await client.listTools();
  const { resources } = await client.listResources();
  const instructions = client.getInstructions();
  await client.close();
  assert.match(
    instructions ?? '',
    /https:\/\/docs\.runpod\.io\/api-reference-v2\/overview/
  );
  assert.match(instructions ?? '', /Never read a client's credential store/);
  assert.match(instructions ?? '', /Do not send non-GET requests/);
  assert.match(
    instructions ?? '',
    /Prefer the MCP tools for reads because their results redact secret environment values/
  );
  assert.match(
    instructions ?? '',
    /do not fetch responses that may contain secret environment values/
  );
  assert.match(
    instructions ?? '',
    /never display environment values from a direct response/
  );
  assert.match(
    instructions ?? '',
    /https:\/\/api\.runpod\.io \(spec paths include \/v2\/\)/
  );
  assert.doesNotMatch(
    instructions ?? '',
    /Claude Code-credentials|\.claude\.json|mcpOAuth/
  );
  const names = new Set(tools.map((tool) => tool.name));
  for (const kept of [
    'list-guides',
    'read-guide',
    'describe-tool',
    'report_feedback',
    'create-secret',
    'update-secret',
    'create-registry',
  ]) {
    assert.ok(names.has(kept), `${kept} missing from the default profile`);
  }
  assert.ok(resources.length > 0);
  for (const tool of [...curatedTools, ...generatedTools]) {
    if (!tool.directoryDescription) continue;
    const listed = tools.find((candidate) => candidate.name === tool.name);
    assert.ok(listed?.description?.startsWith(tool.description));
  }
});

test('profileForPath and requestProfile pick the directory surface only at /directory', () => {
  assert.equal(profileForPath('/directory'), 'directory');
  assert.equal(profileForPath('/directory/'), 'directory');
  assert.equal(profileForPath('/'), 'default');
  assert.equal(profileForPath('/directory-x'), 'default');
  assert.equal(requestProfile({ url: '/directory?x=1' }), 'directory');
  assert.equal(requestProfile({ url: '/' }), 'default');
});

test('secret-looking env values are redacted in every profile; secret references are kept', () => {
  const payload = {
    pods: [
      {
        id: 'p1',
        env: {
          JUPYTER_PASSWORD: 'hunter2',
          HF_TOKEN: 'hf_live',
          OPENAI_API_KEY: 'sk-live',
          GH_TOKEN: '{{ RUNPOD_SECRET_GH_TOKEN }}',
          MODEL_NAME: 'qwen',
          PUBLIC_KEY: 'ssh-ed25519 AAAA me',
        },
      },
    ],
  };
  const redacted = redactSecretEnv(payload) as typeof payload;
  const env = redacted.pods[0].env;
  assert.equal(env.JUPYTER_PASSWORD, REDACTED);
  assert.equal(env.HF_TOKEN, REDACTED);
  assert.equal(env.OPENAI_API_KEY, REDACTED);
  assert.equal(env.GH_TOKEN, '{{ RUNPOD_SECRET_GH_TOKEN }}');
  assert.equal(env.MODEL_NAME, 'qwen');
  assert.equal(env.PUBLIC_KEY, 'ssh-ed25519 AAAA me');
  assert.equal(
    payload.pods[0].env.JUPYTER_PASSWORD,
    'hunter2',
    'input mutated'
  );
});

async function withServer<T>(
  listener: Parameters<typeof createServer>[1],
  fn: (baseUrl: string) => Promise<T>
): Promise<T> {
  const server: Server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('an unauthenticated request to /directory points at its own resource metadata', async () => {
  const challenges = await withServer(
    async (req, res) => {
      await handleMcpRequest(req, res).catch(() => {});
    },
    async (baseUrl) => {
      const directory = await fetch(`${baseUrl}/directory`, { method: 'POST' });
      const root = await fetch(`${baseUrl}/`, { method: 'POST' });
      return {
        directory: directory.headers.get('www-authenticate') ?? '',
        root: root.headers.get('www-authenticate') ?? '',
      };
    }
  );
  assert.match(
    challenges.directory,
    /resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource\/directory"/
  );
  assert.match(
    challenges.root,
    /resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource"/
  );
});

// Anthropic's directory lists a connector that manages people's own compute,
// but not one that runs hosted image, video or audio models. The directory
// profile therefore lists text models only and refuses a job sent to any
// other Public Endpoint, on the server, whatever the client says it is.
const CATALOG = [
  ['text-model', 'language', true],
  ['image-model', 'image', true],
  ['video-model', 'video', true],
  ['audio-model', 'audio', true],
  ['offline-video-model', 'video', false],
  ['unlabelled-model', undefined, true],
  // Metadata is free-form JSON: a non-string modality is not a text model.
  ['numeric-modality-model', 7, true],
].map(([aiApiId, source, isLive]) => ({
  id: `cfg-${aiApiId}`,
  aiApiId,
  modelName: aiApiId,
  displayName: aiApiId,
  description: null,
  metadata: JSON.stringify(
    source === undefined ? {} : { source, owner: 'runpod' }
  ),
  isLive,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}));

type Fetch = typeof globalThis.fetch;

const CATALOG_UP = () =>
  Response.json({ data: { allAiApiPublicConfigs: CATALOG } });
const CATALOG_DOWN = () => new Response('upstream down', { status: 502 });

/** Replace global fetch for one test. GraphQL gets the catalog (or the
 *  failure `state.catalog` asks for) and is counted; every other request is
 *  recorded and answered as a submitted job. */
function stubRunpod(
  t: { after: (fn: () => void) => void },
  catalog: () => Response | Promise<Response> = CATALOG_UP,
  catalogWaitMs?: number
) {
  const state = {
    submitted: [] as string[],
    catalogCalls: 0,
    ownershipCalls: 0,
    catalog,
  };
  const real = globalThis.fetch;
  globalThis.fetch = async (input: Parameters<Fetch>[0]) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('graphql')) {
      state.catalogCalls += 1;
      // Yield, so concurrent callers overlap as they would on the network.
      await new Promise((resolve) => setImmediate(resolve));
      return state.catalog();
    }
    // The account lookup: only ids starting abc123 are the caller's own.
    const lookup = /\/v2\/serverless\/([^/?]+)$/.exec(url);
    if (lookup) {
      state.ownershipCalls += 1;
      return lookup[1].startsWith('abc123')
        ? Response.json({ id: lookup[1] })
        : Response.json({ detail: 'endpoint not found' }, { status: 404 });
    }
    state.submitted.push(url);
    return Response.json({ id: 'job-1', status: 'IN_QUEUE' });
  };
  resetPublicEndpointCache(catalogWaitMs);
  t.after(() => {
    globalThis.fetch = real;
    resetPublicEndpointCache();
  });
  return state;
}

async function call(
  client: Client,
  name: string,
  args: Record<string, unknown>
) {
  const result = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { text: string }[];
  };
  return { isError: result.isError === true, text: result.content[0].text };
}

test('directory profile lists text Public Endpoints only', async (t) => {
  stubRunpod(t);
  const directory = await connect({ profile: 'directory' });
  const full = await connect({});
  const { tools } = await directory.listTools();
  const listed = await call(directory, 'list-public-endpoints', {
    includeOffline: true,
  });
  const everything = await call(full, 'list-public-endpoints', {
    includeOffline: true,
  });
  await directory.close();
  await full.close();

  const ids = (text: string) =>
    (JSON.parse(text).endpoints as { endpointId: string }[]).map(
      (endpoint) => endpoint.endpointId
    );
  assert.deepEqual(ids(listed.text), ['text-model']);
  assert.equal(ids(everything.text).length, CATALOG.length);

  const tool = tools.find((entry) => entry.name === 'list-public-endpoints');
  const properties = (tool?.inputSchema.properties ?? {}) as object;
  assert.ok(!('modality' in properties), 'no modality filter to offer');
  assert.doesNotMatch(JSON.stringify(tool), /image|video|audio|flux/i);

  // The default surface keeps its media filter and search examples.
  const defaults = listPublicEndpoints.inputSchema.properties as Record<
    string,
    { description: string }
  >;
  assert.ok('modality' in defaults);
  assert.match(defaults.searchTerm.description, /'video', 'flux'/);
});

const JOB_TOOLS: [string, Record<string, unknown>][] = [
  ['run-endpoint', { input: {} }],
  ['runsync-endpoint', { input: {} }],
  ['retry-job', { jobId: 'job-1' }],
];

test('directory profile refuses jobs and retries on hosted image, video and audio models', async (t) => {
  const state = stubRunpod(t);
  const directory = await connect({ profile: 'directory' });
  for (const [name, rest] of JOB_TOOLS) {
    for (const endpointId of [
      'image-model',
      'video-model',
      'audio-model',
      'offline-video-model',
      'unlabelled-model',
      'numeric-modality-model',
      'VIDEO-MODEL',
    ]) {
      const refused = await call(directory, name, { endpointId, ...rest });
      assert.ok(refused.isError, `${name} ${endpointId}`);
      assert.ok(refused.text.includes(NON_TEXT_PUBLIC_ENDPOINT_ERROR));
      // The refusal is a policy of this server, not a permissions problem,
      // and nothing was sent, so neither generic hint applies.
      assert.ok(refused.text.includes(NON_TEXT_PUBLIC_ENDPOINT_HINT));
      assert.doesNotMatch(refused.text, /API key|outcome_unknown/);
    }
  }
  assert.equal(state.submitted.length, 0, 'a refused job never reaches Runpod');

  for (const [name, rest] of JOB_TOOLS) {
    for (const endpointId of ['text-model', 'abc123ownendpoint']) {
      const ran = await call(directory, name, { endpointId, ...rest });
      assert.ok(!ran.isError, `${name} ${endpointId}: ${ran.text}`);
    }
  }
  await directory.close();
  assert.equal(state.submitted.length, 6);
  assert.equal(
    state.submitted.filter((url) => url.includes('/retry/')).length,
    2
  );
  assert.equal(state.ownershipCalls, 0, 'a current catalog needs no lookup');
});

test('default profile still runs and retries every Public Endpoint', async (t) => {
  const state = stubRunpod(t);
  const full = await connect({});
  for (const [name, rest] of JOB_TOOLS) {
    const ran = await call(full, name, { endpointId: 'video-model', ...rest });
    assert.ok(!ran.isError, `${name}: ${ran.text}`);
  }
  await full.close();
  assert.equal(state.submitted.length, 3);
  assert.equal(state.catalogCalls, 0, 'no catalog lookup off the directory');
});

test("without a catalog, the directory runs only the caller's own endpoints", async (t) => {
  const state = stubRunpod(t, CATALOG_DOWN);
  const directory = await connect({ profile: 'directory' });
  for (const [name, rest] of JOB_TOOLS) {
    // Any id that is not provably the caller's own is refused, hosted or not.
    for (const endpointId of ['text-model', 'video-model', 'mystery-model']) {
      const refused = await call(directory, name, { endpointId, ...rest });
      assert.ok(refused.isError, `${name} ${endpointId}`);
      assert.match(refused.text, /Nothing was sent to Runpod/);
      assert.match(refused.text, /Retry the same call/);
      // Nothing ran, so the result must not say a job may have been submitted.
      assert.doesNotMatch(refused.text, /outcome_unknown|may have/);
    }
    const ran = await call(directory, name, {
      endpointId: 'abc123ownendpoint',
      ...rest,
    });
    assert.ok(!ran.isError, `${name}: ${ran.text}`);
  }
  await directory.close();
  assert.equal(state.submitted.length, 3);
});

test('a failed catalog refresh never lets a hosted media model through', async (t) => {
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  const state = stubRunpod(t);
  const directory = await connect({ profile: 'directory' });
  const run = async (endpointId: string) => {
    const { isError, text } = await call(directory, 'run-endpoint', {
      endpointId,
      input: {},
    });
    return isError ? text : 'ran';
  };

  assert.ok(
    (await run('video-model')).includes(NON_TEXT_PUBLIC_ENDPOINT_ERROR)
  );
  assert.equal(state.catalogCalls, 1);
  // new-model is not in the catalog yet, so with a current copy it runs.
  assert.equal(await run('new-model'), 'ran');

  // Inside the cache window nothing is fetched again.
  now += 60_000;
  assert.ok(
    (await run('image-model')).includes(NON_TEXT_PUBLIC_ENDPOINT_ERROR)
  );
  assert.equal(state.catalogCalls, 1);
  assert.equal(state.ownershipCalls, 0);

  // Past it the catalog is down. What the last copy lists is still refused.
  now += 10 * 60_000;
  state.catalog = CATALOG_DOWN;
  assert.ok(
    (await run('video-model')).includes(NON_TEXT_PUBLIC_ENDPOINT_ERROR)
  );
  // An id it does not list may have become a hosted image model since, so it
  // no longer runs on the copy's say-so; neither does a hosted text model.
  assert.match(await run('new-model'), /Nothing was sent to Runpod/);
  assert.match(await run('text-model'), /Nothing was sent to Runpod/);
  // The caller's own endpoint is proven by the account lookup and runs.
  assert.equal(await run('abc123ownendpoint'), 'ran');
  assert.ok(state.catalogCalls > 1, 'a refresh was attempted');

  // The catalog returns with new-model listed as an image model.
  state.catalog = () =>
    Response.json({
      data: {
        allAiApiPublicConfigs: [
          ...CATALOG,
          {
            ...CATALOG[1],
            id: 'cfg-new-model',
            aiApiId: 'new-model',
          },
        ],
      },
    });
  assert.ok((await run('new-model')).includes(NON_TEXT_PUBLIC_ENDPOINT_ERROR));
  assert.equal(await run('text-model'), 'ran');
  await directory.close();
  assert.equal(state.submitted.length, 3);
});

test('concurrent directory job calls share one catalog request', async (t) => {
  const state = stubRunpod(t);
  const directory = await connect({ profile: 'directory' });
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      call(directory, 'run-endpoint', {
        endpointId: index % 2 ? 'video-model' : 'abc123ownendpoint',
        input: {},
      })
    )
  );
  await directory.close();
  assert.equal(state.catalogCalls, 1);
  assert.equal(results.filter((result) => result.isError).length, 10);
  assert.equal(state.submitted.length, 10);
});

test('a slow catalog does not add to the hosted runsync hold', async (t) => {
  // Time the catalog check took comes out of the wait, on the hosted server.
  const budget = HTTP_LONG_POLL_BUDGET_MS;
  const hosted = (args: Record<string, unknown>, elapsedMs: number) =>
    deductFromRunsyncWait(args, elapsedMs, true).wait;
  assert.equal(hosted({}, 8_000), budget - 8_000);
  assert.equal(hosted({ wait: 20_000 }, 8_000), 12_000);
  assert.equal(hosted({ wait: 300_000 }, 8_000), budget - 8_000);
  assert.equal(hosted({ wait: 2_000 }, 8_000), 1_000, 'never below the floor');
  assert.equal(hosted({ wait: 'soon' }, 8_000), 'soon', 'left for the handler');
  assert.equal(hosted({}, 0), undefined, 'no check, no change');
  assert.equal(deductFromRunsyncWait({}, 8_000, false).wait, undefined);

  // And the check itself gives up on a catalog that does not answer in time.
  let release: (response: Response) => void = () => {};
  const state = stubRunpod(
    t,
    () => new Promise<Response>((resolve) => (release = resolve)),
    20
  );
  const directory = await connect({ profile: 'directory' });
  const startedAt = Date.now();
  const refused = await call(directory, 'runsync-endpoint', {
    endpointId: 'mystery-model',
    input: {},
  });
  assert.ok(refused.isError);
  assert.match(refused.text, /Nothing was sent to Runpod/);
  assert.ok(Date.now() - startedAt < 2_000, 'did not wait for the catalog');
  assert.equal(state.submitted.length, 0);
  // The caller's own endpoint does not depend on the catalog answering.
  const own = await call(directory, 'runsync-endpoint', {
    endpointId: 'abc123ownendpoint',
    input: {},
  });
  assert.ok(!own.isError, own.text);

  // The refresh that was started finishes for the next caller.
  release(CATALOG_UP());
  await new Promise((resolve) => setTimeout(resolve, 20));
  const ran = await call(directory, 'runsync-endpoint', {
    endpointId: 'text-model',
    input: {},
  });
  await directory.close();
  assert.ok(!ran.isError, ran.text);
  assert.equal(state.catalogCalls, 1);
});
