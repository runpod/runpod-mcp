import { DESCRIBE_TOOL_NAME } from './on-demand.js';

const COMPUTE_CATALOG = [
  'get-capacity',
  'list-cpu-types',
  'list-data-centers',
  'list-gpu-types',
];

export const TOOLSETS = {
  pods: [
    ...COMPUTE_CATALOG,
    'create-pod',
    'delete-pod',
    'delete-queued-pod',
    'exec-pod',
    'get-pod',
    'get-queued-pod',
    'get-template',
    'list-network-volumes',
    'list-pods',
    'list-queued-pods',
    'list-templates',
    'pod-action',
    'stream-pod-logs',
    'update-pod',
  ],
  serverless: [
    ...COMPUTE_CATALOG,
    'cancel-job',
    'create-endpoint',
    'delete-endpoint',
    'endpoint-health',
    'get-endpoint',
    'get-job-status',
    'get-template',
    'list-endpoint-workers',
    'list-endpoints',
    'list-network-volumes',
    'list-templates',
    'purge-endpoint-queue',
    'retry-job',
    'run-endpoint',
    'runsync-endpoint',
    'stream-job',
    'stream-worker-logs',
    'update-endpoint',
  ],
  storage: [
    'create-global-volume',
    'create-network-volume',
    'delete-global-volume',
    'delete-network-volume',
    'get-global-volume',
    'get-network-volume',
    'list-data-centers',
    'list-global-volumes',
    'list-network-volumes',
    'update-global-volume',
    'update-network-volume',
  ],
} as const;

export type Toolset = keyof typeof TOOLSETS;

export const TOOLSET_PATH = '/toolsets';

function isToolset(name: string): name is Toolset {
  return Object.hasOwn(TOOLSETS, name);
}

/** Undefined uses the full catalog. An invalid explicit selection fails. */
export function parseToolsets(
  value: string | undefined
): Toolset[] | undefined {
  if (value === undefined) return undefined;
  const toolsets = new Set<Toolset>();
  for (const name of value.split(',').map((part) => part.trim())) {
    if (!isToolset(name))
      throw new Error(
        'RUNPOD_MCP_TOOLSETS must contain one or more of pods, serverless, storage.'
      );
    toolsets.add(name);
  }
  return [...toolsets];
}

/** Undefined is outside the toolset namespace. Null is an unknown endpoint. */
export function toolsetForPath(path: string): Toolset | null | undefined {
  if (path === TOOLSET_PATH) return null;
  if (!path.startsWith(`${TOOLSET_PATH}/`)) return undefined;
  const name = path.slice(TOOLSET_PATH.length + 1);
  return isToolset(name) ? name : null;
}

export function toolsetToolNames(
  toolsets: readonly Toolset[]
): ReadonlySet<string> {
  return new Set([
    DESCRIBE_TOOL_NAME,
    ...toolsets.flatMap((toolset) => TOOLSETS[toolset]),
  ]);
}
