// The precompiled validators (specgen/generator/validators.ts) against the
// ones compiled on first use: same schemas covered, same verdicts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generatedTools } from '#src/specgen/generated/tools.gen';
import { validatedInputSchemas } from '#src/specgen/server';
import {
  schemaKey,
  schemaViolations,
  usePrecompiledValidators,
  type SchemaValidator,
} from '#src/specgen/validate';
import { buildValidatorsModule } from '../specgen/generator/validators.js';

async function loadPrecompiled(): Promise<Record<string, SchemaValidator>> {
  // Inside the package, so the module's imports of Ajv's helpers resolve.
  const dir = mkdtempSync(join(process.cwd(), '.validators-test-'));
  try {
    const file = join(dir, 'validators.mjs');
    writeFileSync(file, buildValidatorsModule(validatedInputSchemas()));
    const module = (await import(pathToFileURL(file).href)) as {
      default: Record<string, SchemaValidator>;
    };
    return module.default;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function inputSchema(name: string): object {
  const tool = generatedTools.find((candidate) => candidate.name === name);
  assert.ok(tool, name);
  return tool.inputSchema;
}

const CASES: { tool: string; args: Record<string, unknown> }[] = [
  { tool: 'get-pod', args: { id: 'abc' } },
  { tool: 'get-pod', args: {} },
  { tool: 'get-pod', args: { id: 7, extra: true } },
  { tool: 'create-pod', args: { body: { name: 'a', gpu: { count: 'two' } } } },
  { tool: 'create-pod', args: { body: { imageName: null, ports: 'none' } } },
  { tool: 'pod-action', args: { id: 'abc', body: { action: 'explode' } } },
];

test('the build holds a validator for every checked schema', async () => {
  const precompiled = await loadPrecompiled();
  for (const schema of validatedInputSchemas()) {
    assert.equal(typeof precompiled[schemaKey(schema)], 'function');
  }
});

test('a precompiled validator reports what the compiled one reports', async () => {
  const precompiled = await loadPrecompiled();
  const compiled = CASES.map(({ tool, args }) =>
    schemaViolations(structuredClone(inputSchema(tool)), args)
  );
  usePrecompiledValidators(precompiled);
  try {
    const fromBuild = CASES.map(({ tool, args }) =>
      schemaViolations(structuredClone(inputSchema(tool)), args)
    );
    assert.deepEqual(fromBuild, compiled);
    assert.ok(compiled.some((violations) => violations.length > 0));
    assert.ok(compiled.some((violations) => violations.length === 0));
  } finally {
    usePrecompiledValidators({});
  }
});

test('a schema the build did not cover is compiled on first use', () => {
  usePrecompiledValidators({});
  const schema = {
    type: 'object',
    properties: { n: { type: 'integer' } },
    required: ['n'],
  };
  assert.deepEqual(
    schemaViolations(schema, { n: 'x' }).map(({ keyword }) => keyword),
    ['type']
  );
});
