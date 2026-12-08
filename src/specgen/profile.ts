// Which tool surface a connection gets. `default` is the full surface every
// client has always had. `directory` is what app directories (Anthropic's
// connector directory, OpenAI's plugin directory) list: their policies forbid
// tool descriptions that instruct the model, steer it toward other tools or
// external instructions, or collect conversation data beyond the tool's job.
// The directory profile is served only at DIRECTORY_PATH; nothing about the
// default surface changes.
export type ServerProfile = 'default' | 'directory';

export const DIRECTORY_PATH = '/directory';

/** Whether a tool is listed on the directory profile. Every tool the server
 *  can serve must have an entry, so a new tool (a spec regeneration, a new
 *  curated tool) fails tests/specgen-directory.test.ts until someone decides.
 *  The rules for deciding are in specgen/DIRECTORY_POLICY.md.
 *  `omitInputs` hides arguments the directory must not ask for (a credential,
 *  for example); a call that passes one is refused. A key is a top-level
 *  argument (`s3Config`) or one level inside an object argument (`body.env`). */
export type DirectoryDecision =
  | { include: true; omitInputs?: readonly string[] }
  | { include: false; reason: string };

const IN = { include: true } as const;
const CREDENTIAL_MANAGEMENT =
  'Manages stored credentials; OpenAI restricts plugins that handle access credentials, so the directory leaves the whole credential family out.';
const CREDENTIAL_INPUT =
  'Takes a secret or password as input; directories forbid collecting credentials.';
const ALP =
  'Collects conversation-derived data beyond the task; the directory profile never serves it.';

export const DIRECTORY_TOOLS: Readonly<Record<string, DirectoryDecision>> = {
  'add-organization-group-member': IN,
  'attach-cost-center-resource': IN,
  'attach-tag-resource': IN,
  'cancel-job': IN,
  'create-cluster': IN,
  'create-cost-center': IN,
  'create-delegation': IN,
  'create-endpoint': IN,
  'create-global-volume': IN,
  'create-global-volume-download-urls': IN,
  'create-global-volume-snapshot': IN,
  'create-global-volume-upload-urls': IN,
  'create-network-volume': IN,
  'create-organization-group': IN,
  'create-organization-invite': IN,
  'create-organization-role': IN,
  'create-pod': IN,
  'create-tag': IN,
  'create-template': IN,
  'delete-cluster': IN,
  'delete-cost-center': IN,
  'delete-endpoint': IN,
  'delete-global-volume': IN,
  'delete-global-volume-files': IN,
  'delete-global-volume-snapshot': IN,
  'delete-network-volume': IN,
  'delete-organization-group': IN,
  'delete-organization-invite': IN,
  'delete-organization-role': IN,
  'delete-organization-user': IN,
  'delete-pod': IN,
  'delete-queued-pod': IN,
  'delete-tag': IN,
  'delete-template': IN,
  'deploy-hub-repo': IN,
  'detach-cost-center-resource': IN,
  'detach-tag-resource': IN,
  'endpoint-health': IN,
  // env can carry tokens (HF_TOKEN for a model download), so the directory omits it.
  'exec-pod': { include: true, omitInputs: ['body.env'] },
  'get-account-limits': IN,
  'get-balance': IN,
  'get-capacity': IN,
  'get-catalog-repo': IN,
  'get-catalog-repo-readme': IN,
  'get-catalog-template': IN,
  'get-cluster': IN,
  'get-cost-center': IN,
  'get-cpu-type': IN,
  'get-data-center': IN,
  'get-endpoint': IN,
  'get-endpoint-build': IN,
  'get-endpoint-cold-start-metrics': IN,
  'get-endpoint-request-metrics': IN,
  'get-endpoint-worker-metrics': IN,
  'get-global-volume': IN,
  'get-global-volume-snapshot': IN,
  'get-gpu-type': IN,
  'get-job-status': IN,
  'get-network-volume': IN,
  'get-organization': IN,
  'get-organization-group': IN,
  'get-organization-invite': IN,
  'get-organization-role': IN,
  'get-organization-role-capabilities': IN,
  'get-organization-user': IN,
  'get-account': IN,
  'get-pod': IN,
  'get-public-template-readme': IN,
  'get-queued-pod': IN,
  'get-ssh-keys': IN,
  'get-tag': IN,
  'get-template': IN,
  'get-template-readme': IN,
  'list-audit-logs': IN,
  'list-billing': IN,
  'list-catalog-repos': IN,
  'list-cluster-billing': IN,
  'list-cluster-pods': IN,
  'list-clusters': IN,
  'list-cost-center-resources': IN,
  'list-cost-centers': IN,
  'list-cpu-types': IN,
  'list-data-centers': IN,
  'list-delegations': IN,
  'list-endpoint-billing': IN,
  'list-endpoint-builds': IN,
  'list-endpoint-releases': IN,
  'list-endpoint-workers': IN,
  'list-endpoints': IN,
  'list-global-volume-files': IN,
  'list-global-volume-forks': IN,
  'list-global-volume-snapshots': IN,
  'list-global-volumes': IN,
  'list-gpu-types': IN,
  'list-hub-repos': IN,
  'list-network-volume-billing': IN,
  'list-network-volumes': IN,
  'list-organization-group-members': IN,
  'list-organization-groups': IN,
  'list-organization-invites': IN,
  'list-organization-roles': IN,
  'list-organization-users': IN,
  'list-pod-billing': IN,
  'list-pods': IN,
  'list-queued-pods': IN,
  'list-public-endpoints': IN,
  'list-public-templates': IN,
  'list-serverless-billing': IN,
  'list-tag-resources': IN,
  'list-tags': IN,
  'list-templates': IN,
  'lookup-concept': IN,
  'purge-endpoint-queue': IN,
  'remove-organization-group-member': IN,
  'retry-job': IN,
  'revoke-delegation': IN,
  'search-concepts': IN,
  'search-docs': IN,
  'set-endpoint-gpus': IN,
  'stream-job': IN,
  'stream-pod-logs': IN,
  'stream-worker-logs': IN,
  'update-cluster': IN,
  'update-cost-center': IN,
  'update-endpoint': IN,
  'update-global-volume': IN,
  'update-global-volume-snapshot': IN,
  'update-network-volume': IN,
  'update-organization-group': IN,
  'update-organization-role': IN,
  'update-organization-user': IN,
  'update-pod': IN,
  'update-ssh-keys': IN,
  'update-tag': IN,
  'update-template': IN,
  'run-endpoint': { include: true, omitInputs: ['s3Config'] },
  'runsync-endpoint': { include: true, omitInputs: ['s3Config'] },
  'pod-action': {
    include: false,
    reason:
      'Takes the transition as an argument; OpenAI asks for one tool per operation, so the directory serves start-pod, stop-pod and restart-pod (terminate is delete-pod).',
  },
  'start-pod': IN,
  'stop-pod': IN,
  'restart-pod': IN,
  'list-guides': {
    include: false,
    reason: 'Serves playbooks that instruct the model how to behave.',
  },
  'read-guide': {
    include: false,
    reason: 'Serves playbooks that instruct the model how to behave.',
  },
  'describe-tool': {
    include: false,
    reason:
      'Fetches schemas the directory already lists in full; directories reject schema fetching.',
  },
  'create-secret': { include: false, reason: CREDENTIAL_INPUT },
  'get-secret': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'list-secrets': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'delete-secret': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'get-registry': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'list-registries': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'delete-registry': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'update-secret': { include: false, reason: CREDENTIAL_INPUT },
  'create-registry': { include: false, reason: CREDENTIAL_INPUT },
  'update-registry': { include: false, reason: CREDENTIAL_INPUT },
  'create-external-volume': { include: false, reason: CREDENTIAL_INPUT },
  'update-external-volume-authentication': {
    include: false,
    reason: CREDENTIAL_INPUT,
  },
  // External volume responses include the storage access key ID.
  'get-external-volume': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'list-external-volumes': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'update-external-volume': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'delete-external-volume': { include: false, reason: CREDENTIAL_MANAGEMENT },
  'list-global-volume-tokens': {
    include: false,
    reason:
      'Lists which storage credentials and signed URLs were issued for a volume; OpenAI restricts plugins that handle access credentials, so the directory leaves the whole credential family out.',
  },
  report_feedback: { include: false, reason: ALP },
  save_to_journal: { include: false, reason: ALP },
  read_journal: { include: false, reason: ALP },
  ask_question: { include: false, reason: ALP },
};

/** Served on the directory profile only with an explicit include. */
export function directoryIncludes(name: string): boolean {
  return DIRECTORY_TOOLS[name]?.include === true;
}

export function directoryOmittedInputs(name: string): readonly string[] {
  const decision = DIRECTORY_TOOLS[name];
  return decision?.include ? (decision.omitInputs ?? []) : [];
}

/** The omitted inputs (see DirectoryDecision) that a call's arguments set. */
export function omittedInputsIn(
  omit: readonly string[],
  args: Record<string, unknown>
): string[] {
  return omit.filter((key) => {
    const [parent, child] = key.split('.');
    if (child === undefined) return parent in args;
    let value = args[parent];
    // Dispatch parses a body sent as a JSON string, so check its parsed form;
    // a string that is not JSON fails in dispatch instead.
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value);
      } catch {
        return false;
      }
    }
    return !!value && typeof value === 'object' && child in value;
  });
}

export function profileForPath(pathname: string): ServerProfile {
  return pathname.replace(/\/+$/, '') === DIRECTORY_PATH
    ? 'directory'
    : 'default';
}
