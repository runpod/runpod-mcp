// The two tools a bounded surface falls back on (src/specgen/tool-budget.ts).
// A host that caps the model's tool count leaves part of this server unlisted,
// and these are how the agent still reaches it: find-tools searches the whole
// surface, describe-tool returns a match's full schema, and call-tool runs it.
//
// They are listed only when the surface did not fit, so a host that serves
// every tool never sees them. Both stay callable when unlisted, like any other
// tool this server knows.
//
// The directory profile never serves them: it lists every tool in full, so
// there is nothing to find, and its policy asks for one tool per operation
// rather than a runner for other tools (src/specgen/profile.ts).

import { DESCRIBE_TOOL_NAME, type ListableTool } from '../on-demand.js';
import type { CuratedTool } from '../types.js';
import type { ToolResult } from '../dispatch.js';
import { badRequest, ok } from './util.js';

export const FIND_TOOLS_NAME = 'find-tools';
export const CALL_TOOL_NAME = 'call-tool';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 25;
const SUMMARY_CHARS = 160;

/** Runs a tool by name exactly as tools/call would. Resolves to the tool's own
 *  result, including its 404 for a name this server does not serve. */
export type ToolRunner = (
  name: string,
  args: Record<string, unknown>
) => Promise<ToolResult>;

export function createFindToolsTool(served: () => ListableTool[]): CuratedTool {
  return {
    name: FIND_TOOLS_NAME,
    title: 'Find tools',
    description: `Search this server's whole tool list by name, title or description. This host did not list every tool, because it caps how many one model can hold: the tools a Runpod task needs first are listed, and everything else is found here. Answers with the name, title and a one-line summary of each match. Call ${DESCRIBE_TOOL_NAME} for a match's full argument schema, then ${CALL_TOOL_NAME} to run it with those arguments.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Words to match, e.g. "audit" or "cost center". Omitted, the answer lists the tools this host did not show.',
        },
        limit: {
          type: 'integer',
          description: `Most matches to return, ${DEFAULT_LIMIT} by default and ${MAX_LIMIT} at most.`,
        },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    handler: async (_ctx, args) => {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      const limit = clampLimit(args.limit);
      const tools = served();
      const matches = rank(query, tools)
        .slice(0, limit)
        .map((tool) => ({
          name: tool.name,
          title: tool.title,
          summary: summaryOf(tool.description),
        }));
      return ok({
        query,
        matches,
        matched: matches.length,
        hint: matches.length
          ? `${DESCRIBE_TOOL_NAME} returns a match's full argument schema; ${CALL_TOOL_NAME} runs it.`
          : 'No tool matched those words. Try one word of the operation, such as a resource family ("tag", "secret", "organization") or an action ("list", "delete").',
      });
    },
  };
}

export function createCallToolTool(run: ToolRunner): CuratedTool {
  return {
    name: CALL_TOOL_NAME,
    title: 'Call tool',
    description: `Run one tool by name with the arguments its schema defines. This host did not list every tool, because it caps how many one model can hold: use ${FIND_TOOLS_NAME} to locate a tool and ${DESCRIBE_TOOL_NAME} for its argument schema, then this tool with that name and those arguments. The call is validated against the named tool's own schema and its result is returned unchanged.`,
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: `A tool name exactly as ${FIND_TOOLS_NAME} or this server's list spells it.`,
        },
        arguments: {
          type: 'object',
          description: `The named tool's arguments, as ${DESCRIBE_TOOL_NAME} defines them. Omit when the tool takes none.`,
          additionalProperties: true,
        },
      },
      required: ['name'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    handler: async (_ctx, args) => {
      const name = String(args.name ?? '');
      if (name === CALL_TOOL_NAME)
        return badRequest(
          `${CALL_TOOL_NAME} runs another tool; it cannot run itself.`
        );
      const callArgs = args.arguments ?? {};
      if (typeof callArgs !== 'object' || Array.isArray(callArgs))
        return badRequest('arguments must be an object of named arguments.');
      return run(name, callArgs as Record<string, unknown>);
    },
  };
}

function clampLimit(value: unknown): number {
  const limit = typeof value === 'number' ? Math.floor(value) : DEFAULT_LIMIT;
  if (!Number.isFinite(limit)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, limit));
}

// Name beats title beats description: an agent searching "create pod" means
// the tool called create-pod, not the one whose prose mentions a pod.
function rank(query: string, tools: ListableTool[]): ListableTool[] {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const scored = tools.map((tool) => ({
    tool,
    score: words.length ? scoreOf(words, tool) : 1,
  }));
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .map((entry) => entry.tool);
}

function scoreOf(words: string[], tool: ListableTool): number {
  const name = tool.name.toLowerCase();
  const title = tool.title.toLowerCase();
  const description = tool.description.toLowerCase();
  let score = 0;
  for (const word of words) {
    if (name === word) score += 1000;
    if (name.startsWith(word)) score += 300;
    if (name.split('-').includes(word)) score += 200;
    else if (name.includes(word)) score += 60;
    if (title.includes(word)) score += 20;
    if (description.includes(word)) score += 4;
  }
  return score;
}

function summaryOf(description: string): string {
  const first = description.split(/(?<=[.!?])\s+/)[0] ?? description;
  return first.length > SUMMARY_CHARS
    ? `${first.slice(0, SUMMARY_CHARS - 1).trimEnd()}…`
    : first;
}
