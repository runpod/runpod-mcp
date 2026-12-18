// The specgen drift gates, ported from the specgen repo's vitest suite:
//  - spec parity: every OpenAPI operation is generated or explicitly excluded
//  - schema gate: every inputSchema compiles as self-contained JSON Schema
//  - offline handshake: no key -> full tool list, and a call fails as a 401
//    tool result, never a crash
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { SPEC_PATH } from '../specgen/generator/spec-path.js';
import { Ajv } from 'ajv';
import { getTokenizer } from '@anthropic-ai/tokenizer';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { generatedTools } from '#src/specgen/generated/tools.gen';
import { listTool, type ListableTool } from '#src/specgen/on-demand';
import { curatedTools, createSpecgenServer } from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { createSearchDocsTool } from '#src/specgen/tools/search';

const spec = parse(readFileSync(SPEC_PATH, 'utf8'));
const config = parse(readFileSync('specgen/generator-config.yaml', 'utf8'));
const exclusions: Record<string, { replacedBy?: string; reason?: string }> =
  config.exclude ?? {};

const specOperationIds = new Set<string>();
for (const pathItem of Object.values(
  spec.paths as Record<string, Record<string, { operationId: string }>>
)) {
  for (const method of ['get', 'put', 'post', 'delete', 'patch']) {
    if (pathItem[method]) specOperationIds.add(pathItem[method].operationId);
  }
}

const servedNames = new Set(
  [...curatedTools, ...generatedTools].map((tool) => tool.name)
);

test('spec parity: every operation is generated or explicitly excluded', () => {
  const generatedIds = new Set(generatedTools.map((tool) => tool.operationId));
  for (const operationId of specOperationIds) {
    assert.ok(
      generatedIds.has(operationId) || operationId in exclusions,
      `operation ${operationId} is neither generated nor excluded`
    );
  }
  for (const tool of generatedTools) {
    assert.ok(specOperationIds.has(tool.operationId), tool.operationId);
  }
});

test('every exclusion states a reason; replacements are actually served', () => {
  for (const [operationId, exclusion] of Object.entries(exclusions)) {
    assert.ok(exclusion?.reason, `exclusion ${operationId} states no reason`);
    if (exclusion.replacedBy) {
      assert.ok(
        servedNames.has(exclusion.replacedBy),
        `exclusion ${operationId}: replacement ${exclusion.replacedBy} not served`
      );
    }
  }
});

// The property names a schema declares, following $ref.
function propertyNames(node: unknown, seen = new Set<string>()): string[] {
  if (!node || typeof node !== 'object') return [];
  const { $ref } = node as { $ref?: string };
  if ($ref) {
    if (seen.has($ref)) return [];
    seen.add($ref);
    const path = $ref.slice(2).split('/');
    return propertyNames(
      path.reduce((at, key) => at?.[key], spec),
      seen
    );
  }
  return Object.entries(node).flatMap(([key, value]) =>
    key === 'properties' && value && typeof value === 'object'
      ? [...Object.keys(value), ...propertyNames(value, seen)]
      : propertyNames(value, seen)
  );
}

// Global volume files move through signed URLs, one per file. An operation
// that returns S3 credentials for a whole volume stays excluded, so they
// never reach the model's context or the transcript.
test('no generated tool returns storage credentials', () => {
  const leaking = generatedTools.filter((tool) => {
    const { responses } = spec.paths[tool.path][tool.method.toLowerCase()];
    const success = Object.entries(responses ?? {}).filter(([status]) =>
      status.startsWith('2')
    );
    return propertyNames(success).some((name) =>
      ['secretAccessKey', 'sessionToken'].includes(name)
    );
  });
  assert.deepEqual(
    leaking.map((tool) => tool.name),
    []
  );
});

test('no name collisions between curated and generated tools', () => {
  const names = [...curatedTools, ...generatedTools].map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
});

test('every inputSchema compiles as a self-contained JSON Schema', () => {
  const ajv = new Ajv({ strict: false, validateFormats: false });
  for (const tool of [...generatedTools, ...curatedTools]) {
    assert.doesNotThrow(
      () => ajv.compile(structuredClone(tool.inputSchema)),
      tool.name
    );
    assert.ok(tool.description.length > 10, `${tool.name} has no description`);
  }
  for (const tool of generatedTools) {
    assert.ok(
      !JSON.stringify(tool.inputSchema).includes('#/components/'),
      `${tool.name} leaks OpenAPI component refs`
    );
  }
});

test('offline handshake: keyless server lists 57 tools; a call 401s as a tool result', async (t) => {
  const saved = process.env.RUNPOD_API_KEY;
  delete process.env.RUNPOD_API_KEY;
  t.after(() => {
    if (saved !== undefined) process.env.RUNPOD_API_KEY = saved;
  });
  const server = createSpecgenServer(createToolContext(), 'test');
  const client = new Client({ name: 'test', version: '1' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(st), client.connect(ct)]);
  const { tools } = await client.listTools();
  // + 1: describe-tool is served alongside the curated overlay.
  assert.equal(tools.length, generatedTools.length + curatedTools.length + 1);
  assert.ok(tools.length >= 57, `surface shrank to ${tools.length}`);
  const res = (await client.callTool({ name: 'list-pods', arguments: {} })) as {
    isError?: boolean;
    content: Array<{ text: string }>;
  };
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /API key/i);
  await client.close();
});

test('dispatch 400s a missing required argument instead of calling the API', async () => {
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');
  const tool = generatedTools.find((t) => t.name === 'get-gpu-type')!;
  const boom = new Proxy(
    {},
    {
      get() {
        throw new Error('API must not be called');
      },
    }
  );
  const result = await dispatchGeneratedTool(
    boom as never,
    tool,
    { gpuTypeId: 'stale-arg-name' } // the old name — must not silently vanish
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.match(JSON.stringify(result.payload), /Missing required argument.*id/);
});

// A spec-declared `explode: false` query param must reach the API as ONE
// comma-joined value. openapi-fetch's default serializer repeats the key per
// array item, and upstream rejects that outright ("parameter 'regions' is not
// exploded, but is specified multiple times"). Found by hand against the
// preview on 2026-09-08: single-value filters passed, multi-value ones 400'd,
// which is the shape of bug that survives casual testing.
//
// Asserted on the outgoing REQUEST URL, not on the query object dispatch hands
// the SDK. The bug was never in our string — it was in how openapi-fetch
// serialized it — so stubbing the client out would test the input to the
// component that was broken and take the rest on faith. Running the real
// client against a stub fetch tests the wire format that actually 400'd, and
// getAll() proves there is exactly ONE param rather than two.
test('non-exploded array query params are comma-joined, not repeated', async () => {
  const { createRunpodClient } = await import('@runpod/typescript-api-sdk');
  const { generatedTools } = await import(
    '../src/specgen/generated/tools.gen.js'
  );
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');

  const seen: Request[] = [];
  const client = createRunpodClient({
    apiKey: 'test-key',
    baseUrl: 'https://example.test',
    retry: false,
    fetch: async (input, init) => {
      seen.push(new Request(input, init));
      return new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  const dcs = generatedTools.find((t) => t.name === 'list-data-centers')!;
  assert.equal(
    dcs.params.find((p) => p.name === 'regions')?.explode,
    false,
    'regions must be marked non-exploded'
  );

  const multi = await dispatchGeneratedTool(client, dcs, {
    regions: ['EUROPE', 'ASIA'],
    compliance: ['GDPR', 'HIPAA'],
  });
  assert.equal(multi.ok, true);
  const q = new URL(seen[0].url).searchParams;
  assert.deepEqual(q.getAll('regions'), ['EUROPE,ASIA']);
  assert.deepEqual(q.getAll('compliance'), ['GDPR,HIPAA']);

  // A single-element array must serialize the same way — no special case.
  await dispatchGeneratedTool(client, dcs, { regions: ['EUROPE'] });
  assert.deepEqual(new URL(seen[1].url).searchParams.getAll('regions'), [
    'EUROPE',
  ]);

  // A non-array value is untouched.
  await dispatchGeneratedTool(client, dcs, { globalNetwork: true });
  assert.equal(new URL(seen[2].url).searchParams.get('globalNetwork'), 'true');
});

// The mirror of the missing-required gate. A plausible-but-wrong argument name
// used to be dropped in silence: `includeAvailability` is the v1 spelling of
// what v2 calls `include=AVAILABILITY`, and sending it returned a cheerful 200
// with no availability fields, which reads as a priced, in-stock answer. Found
// by hand against the preview during the 2026-09-08 read-tier pass.
test('dispatch 400s an unknown argument instead of dropping it', async () => {
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');
  const tool = generatedTools.find((t) => t.name === 'list-gpu-types')!;
  const boom = new Proxy(
    {},
    {
      get() {
        throw new Error('API must not be called');
      },
    }
  );
  const result = await dispatchGeneratedTool(boom as never, tool, {
    includeAvailability: true,
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  const body = JSON.stringify(result.payload);
  assert.match(body, /Unknown argument: includeAvailability/);
  // The error has to name the real parameter, or the agent just guesses again.
  assert.match(body, /"include"/);
  assert.match(body, /"product"/);
});

// A body-carrying tool must still accept `body`, which is not a declared param.
test('the body argument is not mistaken for an unknown one', async () => {
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');
  const tool = generatedTools.find((t) => t.name === 'create-pod')!;
  assert.equal(tool.hasBody, true, 'create-pod must carry a body');
  const seen: string[] = [];
  const client = {
    POST: async (path: string, init: Record<string, unknown>) => {
      seen.push(path);
      assert.ok(init.body, 'body must reach the client');
      return { data: { id: 'pod_1' }, response: new Response('{}') };
    },
  };
  const result = await dispatchGeneratedTool(client as never, tool, {
    body: { name: 'x', imageName: 'y' },
  });
  assert.equal(result.ok, true, JSON.stringify(result.payload));
  assert.equal(seen.length, 1);
});

// Some MCP clients hand a nested object argument over as a JSON string. That
// used to reach upstream verbatim and come back as "$: got string, want
// object", which never says the body was stringified — so the agent re-reads
// the schema it already followed. Found by hand: it blocked every
// body-carrying tool from the Claude Code client during the write-tier pass.
test('a stringified JSON body is parsed, not forwarded as a string', async () => {
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');
  const tool = generatedTools.find((t) => t.name === 'create-pod')!;
  const seen: unknown[] = [];
  const client = {
    POST: async (_p: string, init: Record<string, unknown>) => {
      seen.push(init.body);
      return { data: { id: 'pod_1' }, response: new Response('{}') };
    },
  };
  const result = await dispatchGeneratedTool(client as never, tool, {
    body: JSON.stringify({ name: 'x', image: 'y', gpu: { count: 1 } }),
  });
  assert.equal(result.ok, true, JSON.stringify(result.payload));
  assert.deepEqual(seen[0], { name: 'x', image: 'y', gpu: { count: 1 } });
});

test('a body string that is not JSON is a named 400, not an upstream 422', async () => {
  const { dispatchGeneratedTool } = await import('../src/specgen/dispatch.js');
  const tool = generatedTools.find((t) => t.name === 'create-pod')!;
  const boom = new Proxy(
    {},
    {
      get() {
        throw new Error('API must not be called');
      },
    }
  );
  const result = await dispatchGeneratedTool(boom as never, tool, {
    body: 'not json at all',
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.match(JSON.stringify(result.payload), /not valid JSON/);
});

test('generation freshness check rejects stale schemas and config without writing output', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } =
    await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const { stringify } = await import('yaml');
  const temp = mkdtempSync(join(tmpdir(), 'mcp-generation-check-'));
  const generator = fileURLToPath(
    new URL('../specgen/generator/generate-tools.ts', import.meta.url)
  );
  // `--import` takes a URL or bare specifier, not a path. The bare 'tsx' the
  // stdio test uses would not resolve from the temp cwd, so resolve it here —
  // and hand it over as file:// : on Windows an absolute path parses as URL
  // scheme "d:" and Node refuses it (ERR_UNSUPPORTED_ESM_URL_SCHEME).
  const loader = pathToFileURL(
    createRequire(import.meta.url).resolve('tsx')
  ).href;
  const check = () =>
    spawnSync(process.execPath, ['--import', loader, generator, '--check'], {
      cwd: temp,
      env: { ...process.env, RUNPOD_SPEC_PATH: join(temp, 'openapi.yaml') },
      encoding: 'utf8',
      timeout: 10000,
    });
  try {
    mkdirSync(join(temp, 'specgen'));
    writeFileSync(join(temp, 'openapi.yaml'), stringify(spec));
    writeFileSync(
      join(temp, 'specgen/generator-config.yaml'),
      stringify(config)
    );
    const unchanged = check();
    assert.equal(unchanged.status, 0, unchanged.stderr);
    const changed = structuredClone(spec);
    changed.paths['/v2/pods/{id}'].get.parameters = [
      {
        in: 'query',
        name: 'newRequiredFilter',
        required: true,
        schema: { type: 'string' },
      },
    ];
    writeFileSync(join(temp, 'openapi.yaml'), stringify(changed));
    const staleSchema = check();
    assert.equal(staleSchema.status, 1, staleSchema.stderr);
    assert.match(staleSchema.stderr, /Generated tools are stale/);
    writeFileSync(join(temp, 'openapi.yaml'), stringify(spec));
    const changedConfig = structuredClone(config);
    changedConfig.rename.getPod = 'renamed-get-pod';
    writeFileSync(
      join(temp, 'specgen/generator-config.yaml'),
      stringify(changedConfig)
    );
    const staleConfig = check();
    assert.equal(staleConfig.status, 1, staleConfig.stderr);
    assert.equal(
      existsSync(join(temp, 'src')),
      false,
      'check mode must not write generated output'
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

// Every token below is sent on every client handshake and sits in the agent's
// context for the whole session. The budgets pin today's surface as listed
// (schemaOnDemand tools count at their call shape) so a spec pull or a new
// tool cannot regrow it unnoticed; raise one only with the reason in the PR.
// Budgets are in tokens, counted with @anthropic-ai/tokenizer (offline,
// pinned in devDependencies), because tokens are what the agent pays for.
// Counts are approximate: the package's tokenizer predates current Claude
// models, so real counts can drift a few percent, and other model families
// tokenize differently again. The gate catches growth, not exact billing.
// History before 2026-11-19 was kept in serialized bytes (~4.3 B per token):
// The audit-log lookup adds 2,418 B to the default tools/list surface. Keep
// its five filters and pagination inputs visible; this 2 KB increase covers it.
// The 2026-11-05 spec resync adds 31 operations served in full: organization
// groups, roles, invites and members, cost centers, and endpoint metrics.
// They take the generated surface from about 66 KB to about 103 KB.
// The 2026-11-12 resync adds exec-pod (run a command in a Pod), about 2.5 KB
// with its background-download guidance.
// The 2026-11-13 resync adds get-account and the three queued-pod tools, and
// the queue option on create-pod: 106,605 B to 109,068 B.
// The 2026-11-18 resync adds 13 operations served in full: tags (8), template
// READMEs (2), balance, account limits and update-registry: 109,068 B to
// 121,066 B.
// 2026-11-19, budgets switch from bytes to tokens with no change to the
// surface: generated 109,068 B is 24,860 tokens, curated 29,980 B is 7,123
// tokens. The token budgets keep about the headroom the byte budgets had.
// With the 2026-11-18 resync merged in, generated is 121,066 B, 27,761 tokens.
// 2026-11-20, every list follows one paging contract: the lists the API
// returns whole gain limit and cursor, net of the API's paging prose leaving
// list descriptions: generated 121,423 B, 27,761 to 28,036 tokens (+275);
// curated 29,918 B, 7,123 to 7,147 tokens (+24). Both budgets move up by
// the same amount, so each keeps the headroom it had before (about 239 and
// 27 tokens): the gate fails at the same margin, and this change does not
// use up the room the next tool change needs.
// 2026-11-24, the MCP takes its spec from @runpod/typescript-api-sdk 0.10.0
// (production on 2026-11-24): get-catalog-template, list-catalog-repos,
// get-catalog-repo and get-catalog-repo-readme are new, list-public-templates
// gains search, filters and paging, and the GPU type tools gain
// minVcpuCountPerGpu and minRamPerGpu. The four catalog skill operations are
// excluded (list-guides and read-guide serve the same skills). Generated
// 28,036 to 30,006 tokens (+1,970); the budget keeps its 239 tokens of headroom.
// SDK 2.0 adds six external-volume tools and extends schemas for volume
// mounts. With large credential bodies on demand, the generated surface
// grows from 30,006 to 31,170 tokens. The exec-pod timeout guidance adds
// another 101 tokens. Keep the same 239 tokens of headroom.
// The global volume file tools add five operations served in full:
// list-global-volume-files, create-global-volume-upload-urls,
// create-global-volume-download-urls, delete-global-volume-files and
// list-global-volume-tokens. The URL tools say how the agent moves each file
// itself. Generated 31,254 to 33,568 tokens (+2,314); the budget keeps its 239
// tokens of headroom.
const GENERATED_SURFACE_TOKEN_BUDGET = 33_807;
const CURATED_SURFACE_TOKEN_BUDGET = 7_175;
// No one argument description may crowd the surface. The cap was 400 B; the
// longest description on 2026-11-20 is 94 tokens (377 B, templateId on
// create-endpoint). Units for every size limit: docs/size-limits.md.
const ARGUMENT_DESCRIPTION_CAP_TOKENS = 100;

// One tokenizer for the file: the package's countTokens rebuilds it per call,
// which made the per-field walk below take ~9 s.
const tokenizer = getTokenizer();
const countTokens = (text: string) =>
  tokenizer.encode(text.normalize('NFKC'), 'all').length;

type Served = ListableTool;
const servedTokens = (tools: Served[]) =>
  countTokens(JSON.stringify(tools.map((tool) => listTool(tool))));

function longArgumentDescriptions(tools: Served[]): string[] {
  const offenders: string[] = [];
  const walk = (node: unknown, at: string) => {
    if (Array.isArray(node)) {
      node.forEach((child, i) => walk(child, `${at}[${i}]`));
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'description' && typeof value === 'string') {
        const tokens = countTokens(value);
        if (tokens > ARGUMENT_DESCRIPTION_CAP_TOKENS)
          offenders.push(`${at} (${tokens} tokens)`);
      } else walk(value, `${at}.${key}`);
    }
  };
  for (const tool of tools) walk(tool.inputSchema, tool.name);
  return offenders;
}

// stdio always serves search-docs, so the gates measure it with the static set.
const stdioCuratedTools = [
  ...curatedTools,
  createSearchDocsTool(async () => ({ status: 200, body: {} as never })),
];

test('the served tool surface stays within its token budgets', () => {
  const generated = servedTokens(generatedTools);
  const curated = servedTokens(stdioCuratedTools);
  assert.ok(
    generated <= GENERATED_SURFACE_TOKEN_BUDGET,
    `generated tools are ${generated} tokens, budget ${GENERATED_SURFACE_TOKEN_BUDGET}`
  );
  assert.ok(
    curated <= CURATED_SURFACE_TOKEN_BUDGET,
    `curated tools are ${curated} tokens, budget ${CURATED_SURFACE_TOKEN_BUDGET}`
  );
});

// Directory reviews read each top-level argument's type without following
// $ref, and flag an argument that has none.
// Both profiles: the default lists call shapes for schemaOnDemand tools, the
// directory lists every full schema.
test('every top-level argument declares a type', () => {
  const tools = [...stdioCuratedTools, ...generatedTools];
  const listed = [
    ...tools.map((tool) => listTool(tool)),
    ...tools.map((tool) => listTool(tool, 'directory')),
  ];
  const untyped = listed.flatMap((tool) =>
    Object.entries(
      (tool.inputSchema.properties ?? {}) as Record<
        string,
        Record<string, unknown>
      >
    )
      .filter(([, schema]) => !('type' in schema))
      .map(([name]) => `${tool.name}.${name}`)
  );
  assert.deepEqual(untyped, []);
});

// Every served pattern must compile in the regex dialects clients and
// directory scanners use. Unicode property escapes (\p{Z}) don't, and
// OpenAI's tool scan rejects the whole tool over one.
test('every schema pattern is portable', () => {
  const found: string[] = [];
  const walk = (node: unknown, at: string) => {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'pattern' && typeof value === 'string') {
        if (/\\[pP]\{/.test(value)) found.push(`${at}: ${value}`);
        try {
          new RegExp(value);
          new RegExp(value, 'u');
        } catch {
          found.push(`${at}: ${value}`);
        }
      }
      walk(value, `${at}.${key}`);
    }
  };
  for (const tool of [...stdioCuratedTools, ...generatedTools])
    walk(tool.inputSchema, tool.name);
  assert.deepEqual(found, []);
});

test('no argument description exceeds the per-field cap', () => {
  assert.deepEqual(
    [
      ...longArgumentDescriptions(generatedTools),
      ...longArgumentDescriptions(stdioCuratedTools),
    ],
    []
  );
});

test('create tools send the optional Idempotency-Key as a request header', async () => {
  const { createRunpodClient } = await import('@runpod/typescript-api-sdk');
  const { dispatchGeneratedTool } = await import('#src/specgen/dispatch');
  const seen: Request[] = [];
  const client = createRunpodClient({
    apiKey: 'test-key',
    baseUrl: 'https://example.test',
    retry: false,
    fetch: async (input, init) => {
      seen.push(new Request(input, init));
      return Response.json({});
    },
  });

  for (const name of ['create-pod', 'create-endpoint']) {
    const tool = generatedTools.find((entry) => entry.name === name)!;
    for (const key of ['retry-123', null, undefined]) {
      const result = await dispatchGeneratedTool(client, tool, {
        body: {},
        ...(key === undefined ? {} : { 'Idempotency-Key': key }),
      });
      assert.ok(result.ok);
      const request = seen.pop()!;
      assert.equal(request.headers.get('Idempotency-Key'), key ?? null);
      assert.equal(new URL(request.url).search, '');
      assert.deepEqual(await request.json(), {});
    }
  }
});
