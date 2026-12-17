// Mount descriptions are what an agent reads before deciding how to change a
// Pod's storage. They once said a Pod took one network volume and that its
// mounts could never change, so an agent would recreate a Pod rather than
// patch it with update-pod. These tests read the served catalog, not a fixture.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generatedTools } from '#src/specgen/generated/tools.gen';

type Schema = Record<string, unknown> & {
  description?: string;
  $defs?: Record<string, Schema>;
  allOf?: Schema[];
  properties?: Record<string, Schema>;
  $ref?: string;
  maxItems?: number;
};

function schemaOf(name: string): Schema {
  const tool = generatedTools.find((tool) => tool.name === name);
  assert.ok(tool, `${name} is generated`);
  return tool.inputSchema;
}

function descriptions(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => descriptions(child, found));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'description' && typeof value === 'string') found.push(value);
      else descriptions(value, found);
    }
  }
  return found;
}

test('create-pod mounts describe the schema they sit on, including how to change them later', () => {
  const mounts = schemaOf('create-pod').$defs!.Mounts;
  const kinds = mounts.allOf![1].properties!;
  const text = mounts.description!;
  assert.match(text, new RegExp(`up to ${kinds.network.maxItems} entries`));
  for (const kind of Object.keys(kinds)) {
    assert.match(text, new RegExp(`\`${kind}\``), `names ${kind}`);
  }
  assert.match(text, /`update-pod`'s `mounts`/);
  assert.doesNotMatch(text, /one entry each and can be combined/);
  assert.doesNotMatch(text, /cannot change|cannot be cleared/);
});

// A backticked schema name an agent cannot find in the tool it is reading
// is a dead end: it can only guess what the name refers to.
test('storage create tools name only schemas they carry', () => {
  const dangling: string[] = [];
  for (const name of ['create-pod', 'create-cluster', 'create-endpoint']) {
    const schema = schemaOf(name);
    const tool = generatedTools.find((tool) => tool.name === name)!;
    const defs = new Set(Object.keys(schema.$defs ?? {}));
    for (const text of [tool.description, ...descriptions(schema)]) {
      for (const [, ref] of text.matchAll(
        /`([A-Z][a-z]+(?:[A-Z][a-z0-9]*)+)`/g
      )) {
        if (!defs.has(ref)) dangling.push(`${name}: ${ref}`);
      }
    }
  }
  assert.deepEqual(dangling, []);
});

test('update-pod keeps its mount patch schema and the reference to it', () => {
  const tool = generatedTools.find((tool) => tool.name === 'update-pod')!;
  const defs = (tool.inputSchema as Schema).$defs!;
  const request = defs.UpdatePodRequest.allOf![1].properties!;
  assert.equal(request.mounts.$ref, '#/$defs/UpdatePodMounts');
  assert.deepEqual(Object.keys(defs.UpdatePodMounts.properties!).sort(), [
    'external',
    'global',
    'network',
    'persistent',
  ]);
  assert.match(tool.description, /`UpdatePodMounts`/);
});
