// A host hands the model a fixed number of tools and silently drops the rest.
// VS Code caps a session at 128 ("The model only supports 128 tools, N tools
// were not provided to the model") and the cap is shared with the client's
// built-in tools and every other connected server. This server serves about
// 140, so a capped host lost a third of it in an order nobody chose: the tail
// of the file, not the tools a task reaches for.
//
// A budget bounds tools/list instead. When the surface does not fit, the tools
// a Runpod task needs first stay listed and the rest move behind two bridge
// tools (src/specgen/tools/bridge.ts): find-tools searches the whole surface
// and call-tool runs any tool by name. Every tool stays callable through
// tools/call and describable through describe-tool, so a budget changes what
// the handshake carries, never what the server can do.
//
// The budget is opt-in for hosts that do not need it, and automatic for the
// one host whose cap is known: VS Code. A client that does not identify itself
// keeps the full surface.

import type { ListableTool } from './on-demand.js';

export const TOOL_BUDGET_ENV = 'RUNPOD_MCP_TOOL_BUDGET';

/** The tools that carry the rest of the surface, reserved out of the budget
 *  (src/specgen/tools/bridge.ts). describe-tool is not among them: it is a
 *  normal tool, ordered first so a small budget never drops it. */
export const BRIDGE_TOOL_NAMES = ['find-tools', 'call-tool'] as const;

/** VS Code and GitHub Copilot give one model 128 tools for the whole session,
 *  built-ins and every connected server included. Runpod takes 48 of them,
 *  which leaves the rest of the session's surface where the user put it. */
export const CAPPED_HOST_TOOL_BUDGET = 48;

/** Client names whose host caps the model's tool count. VS Code sends
 *  "Visual Studio Code"; Copilot clients send their own product name. */
const CAPPED_HOST = /visual studio code|vscode|copilot/i;

/** The tools a Runpod task needs first, in the order a task tends to need
 *  them: the guide that routes it, the catalog a create starts from, then
 *  Pods, endpoints and jobs, templates, Hub, storage, money and concepts.
 *  Order is priority: a budget keeps a prefix, so this list is deliberately
 *  the size of the VS Code budget less the bridge tools (46 at 48) — every one
 *  of these fits, and the rest of the surface is found rather than listed.
 *  A name the served profile does not have (pod-action on the directory
 *  profile) is simply skipped. */
export const CORE_TOOL_NAMES: readonly string[] = [
  // The routing guide, the procedural docs, and the schema escape hatch.
  'describe-tool',
  'list-guides',
  'read-guide',
  // Compute catalog and live stock: every create starts with one of these.
  'list-gpu-types',
  'list-cpu-types',
  'list-data-centers',
  'get-capacity',
  // Pods.
  'list-pods',
  'get-pod',
  'create-pod',
  'update-pod',
  'delete-pod',
  'pod-action',
  'exec-pod',
  'stream-pod-logs',
  // Endpoints, jobs and workers.
  'list-endpoints',
  'get-endpoint',
  'create-endpoint',
  'update-endpoint',
  'delete-endpoint',
  'endpoint-health',
  'list-endpoint-workers',
  'run-endpoint',
  'runsync-endpoint',
  'get-job-status',
  'cancel-job',
  'retry-job',
  'stream-job',
  'stream-worker-logs',
  'purge-endpoint-queue',
  // Templates.
  'list-templates',
  'get-template',
  'create-template',
  'update-template',
  'delete-template',
  // Hub.
  'list-hub-repos',
  'get-catalog-repo',
  'deploy-hub-repo',
  // Storage: the volume a Pod or endpoint mounts.
  'list-network-volumes',
  'get-network-volume',
  'create-network-volume',
  'delete-network-volume',
  // Money and the account behind it.
  'get-balance',
  'list-billing',
  'get-account',
  // How Runpod works, from the public source for each fact.
  'lookup-concept',
];

const UNBOUNDED = new Set(['', 'off', 'full', 'none', 'unlimited']);

interface ReadBudget {
  /** The variable was set at all, so its value wins over host detection. */
  set: boolean;
  /** Undefined means unbounded ('off', or a value that is not a count). */
  budget?: number;
}

function readBudget(value: string | undefined): ReadBudget {
  if (value === undefined) return { set: false };
  const trimmed = value.trim().toLowerCase();
  // A typo must not hide the surface: report it and serve every tool.
  if (!UNBOUNDED.has(trimmed) && !/^\d+$/.test(trimmed)) {
    console.error('tool_budget_invalid', JSON.stringify({ value }));
    return { set: true };
  }
  if (UNBOUNDED.has(trimmed)) return { set: true };
  return { set: true, budget: Number(trimmed) };
}

/** The configured budget: an explicit option, else RUNPOD_MCP_TOOL_BUDGET,
 *  else the known cap of the client, else unbounded. */
export function resolveToolBudget(
  explicit: number | null | undefined,
  clientName: string | undefined,
  env: string | undefined = process.env[TOOL_BUDGET_ENV]
): number | undefined {
  // `null` opts a caller out of even the host's cap.
  if (explicit !== undefined) return explicit ?? undefined;
  const configured = readBudget(env);
  if (configured.set) return configured.budget;
  return clientName && CAPPED_HOST.test(clientName)
    ? CAPPED_HOST_TOOL_BUDGET
    : undefined;
}

export interface BudgetedSurface<T> {
  /** What tools/list carries: at most the budget, bridge tools included. */
  listed: T[];
  /** Everything else. Still callable by name and describable. */
  hidden: T[];
  /** Whether the surface did not fit, so the bridge tools must be listed. */
  bridge: boolean;
}

/** Splits the served surface into what tools/list carries and what moves
 *  behind the bridge, honouring the core order (CORE_TOOL_NAMES) and keeping
 *  the server's own order for everything after it. */
export function applyToolBudget<T extends { name: string }>(
  tools: readonly T[],
  budget: number | undefined
): BudgetedSurface<T> {
  if (budget === undefined || tools.length <= budget)
    return { listed: [...tools], hidden: [], bridge: false };
  // The bridge costs two slots; a budget that cannot pay for them lists the
  // bridge alone rather than lying about the size.
  const room = Math.max(0, budget - BRIDGE_TOOL_NAMES.length);
  const rank = new Map(CORE_TOOL_NAMES.map((name, index) => [name, index]));
  const afterCore = CORE_TOOL_NAMES.length;
  const ordered = tools
    .map((tool, index) => ({
      tool,
      index,
      rank: rank.get(tool.name) ?? afterCore,
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.tool);
  return {
    listed: ordered.slice(0, room),
    hidden: ordered.slice(room),
    bridge: true,
  };
}

/** The surface as tools/list sends it. */
export function listedSurface(
  tools: readonly ListableTool[],
  budget: number | undefined,
  bridge: readonly ListableTool[]
): ListableTool[] {
  const surface = applyToolBudget(tools, budget);
  return surface.bridge ? [...surface.listed, ...bridge] : surface.listed;
}
