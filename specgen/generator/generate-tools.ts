// Generate MCP tool metadata from the SDK's OpenAPI spec and overrides.
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';
import { generateTools, type GeneratorConfig } from './tools.js';
import { SPEC_PATH } from './spec-path.js';

const spec = parse(readFileSync(SPEC_PATH, 'utf8'));
const config: GeneratorConfig =
  parse(readFileSync('specgen/generator-config.yaml', 'utf8')) ?? {};
const tools = generateTools(spec, config);

if (process.argv.includes('--check')) {
  const { generatedTools } = await import(
    '../../src/specgen/generated/tools.gen.js'
  );
  if (!isDeepStrictEqual(tools, generatedTools)) {
    console.error(
      'Generated tools are stale. Run pnpm generate:tools and commit the result.'
    );
    process.exit(1);
  }
  console.log('Generated tools match the SDK spec and generator config.');
  process.exit(0);
}

const header = `// Code generated from @runpod/typescript-api-sdk/spec/openapi.yaml by specgen/generator/generate-tools.ts; DO NOT EDIT.

export interface GeneratedToolParam {
  name: string;
  location: "path" | "query" | "header";
  /** Spec-declared \`explode: false\`: serialize an array as one comma-joined value. */
  explode?: false;
}

/** MCP tool annotations (tools/list \`annotations\`): behavioral hints hosts use
 *  to decide what needs human approval. */
export interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface GeneratedTool {
  name: string;
  /** Human-readable name hosts show in place of \`name\`. */
  title: string;
  operationId: string;
  description: string;
  /** Served instead of \`description\` in the directory profile. */
  directoryDescription?: string;
  method: string;
  path: string;
  params: GeneratedToolParam[];
  hasBody: boolean;
  annotations: ToolAnnotations;
  /** Listed with its call shape only; describe-tool serves the full schema. */
  schemaOnDemand?: true;
  /** The success body is not JSON (e.g. Markdown); dispatch reads it as text. */
  textResponse?: true;
  /** A list: dispatch pages it through the shared list contract
   *  (src/specgen/pagination.ts). \`rows\` is the response's array; \`api\`
   *  when the API takes limit/cursor, \`memory\` when dispatch pages the whole
   *  response. */
  list?: {
    rows: string;
    paged: "api" | "memory";
    /** Default page size when 20 is wrong for this list. */
    defaultLimit?: number;
  };
  inputSchema: Record<string, unknown>;
}

export const generatedTools: GeneratedTool[] = `;

writeFileSync(
  'src/specgen/generated/tools.gen.ts',
  `${header + JSON.stringify(tools, null, 2)};\n`
);
console.log(
  `generated ${tools.length} tools (${Object.keys(config.exclude ?? {}).length} excluded by config)`
);
