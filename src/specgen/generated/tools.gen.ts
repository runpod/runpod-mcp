// Code generated from @runpod/typescript-api-sdk/spec/openapi.yaml by specgen/generator/generate-tools.ts; DO NOT EDIT.

export interface GeneratedToolParam {
  name: string;
  location: 'path' | 'query';
  /** Spec-declared `explode: false`: serialize an array as one comma-joined value. */
  explode?: false;
}

/** MCP tool annotations (tools/list `annotations`): behavioral hints hosts use
 *  to decide what needs human approval. */
export interface ToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface GeneratedTool {
  name: string;
  /** Human-readable name hosts show in place of `name`. */
  title: string;
  operationId: string;
  description: string;
  /** Served instead of `description` in the directory profile. */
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
   *  (src/specgen/pagination.ts). `rows` is the response's array; `api`
   *  when the API takes limit/cursor, `memory` when dispatch pages the whole
   *  response. */
  list?: {
    rows: string;
    paged: 'api' | 'memory';
    /** Default page size when 20 is wrong for this list. */
    defaultLimit?: number;
  };
  inputSchema: Record<string, unknown>;
}

export const generatedTools: GeneratedTool[] = [
  {
    name: 'add-organization-group-member',
    title: 'Add organization group member',
    operationId: 'addOrganizationGroupMember',
    description:
      'Add a member to a group. Adds the organization member to the group. The group and user must belong to the current organization. Adding an existing member is idempotent and returns the same no-content response.',
    method: 'PUT',
    path: '/v2/organization/groups/{id}/members/{userId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'userId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
        userId: {
          type: 'string',
          minLength: 1,
          description: 'Organization member user ID.',
        },
      },
      required: ['id', 'userId'],
    },
  },
  {
    name: 'attach-cost-center-resource',
    title: 'Attach cost center resource',
    operationId: 'attachCostCenterResource',
    description:
      'Attribute a resource to a cost center. Attributes a resource to a cost center. Repeating the request is a no-op. A resource belongs to at most one cost center; one already attributed elsewhere is rejected with 409 rather than moved.',
    method: 'PUT',
    path: '/v2/cost-centers/{id}/{resourceType}/{resourceId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'resourceType',
        location: 'path',
      },
      {
        name: 'resourceId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
        resourceType: {
          $ref: '#/$defs/ResourceType',
          description: 'Kind of resource.',
          type: 'string',
        },
        resourceId: {
          type: 'string',
          minLength: 1,
          description: 'Resource identifier.',
        },
      },
      required: ['id', 'resourceType', 'resourceId'],
      $defs: {
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
      },
    },
  },
  {
    name: 'attach-tag-resource',
    title: 'Attach tag resource',
    operationId: 'attachTagResource',
    description:
      "Attach a tag to a resource. Attaches a tag to a resource. Repeating the request is a no-op. A resource can carry several tags. Returns 404 when the tag or the resource does not exist or is not the caller's; the detail names a missing resource as `{resourceType}/{resourceId}`.",
    method: 'PUT',
    path: '/v2/tags/{id}/resources/{resourceType}/{resourceId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'resourceType',
        location: 'path',
      },
      {
        name: 'resourceId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
        resourceType: {
          $ref: '#/$defs/ResourceType',
          description: 'Kind of resource.',
          type: 'string',
        },
        resourceId: {
          type: 'string',
          minLength: 1,
          description: 'Resource identifier.',
        },
      },
      required: ['id', 'resourceType', 'resourceId'],
      $defs: {
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
      },
    },
  },
  {
    name: 'create-cluster',
    title: 'Create cluster',
    operationId: 'createCluster',
    description:
      "Create an instant cluster (multiple pods with high-speed interconnect). BILLABLE from creation for every pod in the cluster: it rents compute.podCount identical pods at once, each with compute.gpuCountPerPod GPUs of compute.gpuTypeId — state the hourly price for the total GPU count (podCount * gpuCountPerPod, priced from the catalog tools) and create only after the user's explicit go on that quoted shape and total hourly price. Verify GPU stock first via the catalog tools. The compute shape and type are fixed at creation; only the name can be changed later. The container configuration applies to every pod. For a private image, pass registry (a credential id from list-registries) or a templateId whose template has one; an explicit registry overrides the template's. Delete with delete-cluster when finished.",
    directoryDescription:
      "Create an Instant Cluster: compute.podCount identical Pods joined by a high-speed interconnect, each with compute.gpuCountPerPod GPUs of compute.gpuTypeId. Billable from creation for every Pod in the cluster, at the GPU type's hourly price times the total GPU count. The compute shape and type are fixed at creation; only the name can change later. The container configuration applies to every Pod. A private image uses registry (a container registry credential id) or a template that has one; an explicit registry overrides the template's.",
    method: 'POST',
    path: '/v2/clusters',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateClusterRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        BaseMounts: {
          type: 'object',
          properties: {
            persistent: {
              $ref: '#/$defs/PersistentMount',
            },
            network: {
              type: 'array',
              items: {
                $ref: '#/$defs/NetworkMount',
              },
            },
          },
        },
        ClusterCompute: {
          type: 'object',
          additionalProperties: false,
          description:
            'The homogeneous compute shape of a cluster. Every pod in the cluster is identical: `podCount` pods, each with `gpuCountPerPod` GPUs of type `gpuTypeId`. Total GPUs = `podCount` * `gpuCountPerPod`.',
          required: ['gpuTypeId', 'gpuCountPerPod', 'podCount'],
          properties: {
            gpuTypeId: {
              type: 'string',
              minLength: 1,
              description:
                'GPU type for every pod in the cluster, as returned by GET /v2/catalog/gpus.',
              examples: ['NVIDIA H100 80GB HBM3'],
            },
            gpuCountPerPod: {
              type: 'integer',
              minimum: 1,
              description:
                "Number of GPUs on each pod. Bounded above by the GPU type's per-cloud maximum (GpuType.maxCount); values beyond it are rejected.",
              examples: [8],
            },
            podCount: {
              type: 'integer',
              minimum: 2,
              maximum: 250,
              description: 'Number of pods (nodes) in the cluster.',
              examples: [4],
            },
          },
        },
        ClusterMounts: {
          description:
            'Storage mounts for a cluster create: `persistent` or one `network` volume, not both. Clusters cannot mount global volumes, so `global` is rejected.',
          'x-go-type': 'BaseMounts',
          allOf: [
            {
              $ref: '#/$defs/BaseMounts',
            },
            {
              type: 'object',
              properties: {
                persistent: {
                  type: 'object',
                  properties: {
                    path: {
                      type: 'string',
                      minLength: 1,
                    },
                  },
                },
                network: {
                  type: 'array',
                  maxItems: 1,
                  items: {
                    type: 'object',
                    properties: {
                      path: {
                        type: 'string',
                        minLength: 1,
                      },
                    },
                  },
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        ClusterType: {
          type: 'string',
          description:
            'Cluster type. TRAINING is the generic distributed-training cluster; SLURM provisions a managed Slurm controller/compute topology; RAY provisions a managed Ray head/worker topology; APPLICATION is a general multi-node application cluster.',
          enum: ['APPLICATION', 'TRAINING', 'SLURM', 'RAY'],
          examples: ['TRAINING'],
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        CreateClusterRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              type: 'object',
              required: ['name', 'type', 'compute'],
              description:
                'Request body for creating a cluster. `compute` defines the homogeneous pod shape; the container configuration (image, env, ports, registry, …) applies to every pod.',
              properties: {
                compute: {
                  $ref: '#/$defs/ClusterCompute',
                },
                name: {
                  type: 'string',
                  minLength: 1,
                  examples: ['my-training-cluster'],
                },
                type: {
                  $ref: '#/$defs/ClusterType',
                },
                templateId: {
                  type: 'string',
                  minLength: 1,
                  description:
                    'Pod template for every member pod: it supplies the container settings and the registry credential (an explicit `registry` overrides it). Mutually exclusive with `image`, `args`, `entrypoint`, `cmd`, `disk`, `env`, `ports`; `mounts` combines with it. Must be a non-serverless template you can access.',
                  examples: ['30zmvf89kd'],
                },
                dataCenterIds: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description:
                    'Preferred data centers for placement. Omit or pass an empty array to let the scheduler choose. A cluster is always placed within a single data center.',
                  example: ['US-TX-3'],
                },
                mounts: {
                  $ref: '#/$defs/ClusterMounts',
                },
                startJupyter: {
                  type: 'boolean',
                  default: false,
                  description:
                    'Start Jupyter on every member pod, as on pod create.',
                },
                startSsh: {
                  type: 'boolean',
                  default: false,
                  description:
                    "Provision SSH access on every member pod: injects a PUBLIC_KEY environment variable carrying your account's registered SSH public key. Same semantics as the pod create flag.",
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        NetworkMount: {
          type: 'object',
          required: ['volumeId', 'path'],
          additionalProperties: false,
          description:
            'Reference to a NetworkVolume. Custom paths are honored at runtime on both GPU and CPU pods. On a pod, the volume can be mounted, moved, or unmounted after creation (see `UpdatePodMounts`).',
          properties: {
            volumeId: {
              type: 'string',
              description:
                'ID of an existing NetworkVolume in the same data center as the pod.',
              examples: ['vol_xyz'],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. No default — must be specified explicitly.',
              examples: ['/runpod-volume'],
            },
          },
        },
        PersistentMount: {
          type: 'object',
          required: ['size', 'path'],
          additionalProperties: false,
          description:
            "Host-local persistent storage. Pinned to the pod's host machine — data does not survive a host failure. Disallowed on CPU pods. Mutually exclusive with NetworkMount. Deprecated: prefer NetworkMount for any data you cannot recreate.",
          properties: {
            size: {
              type: 'integer',
              minimum: 10,
              description:
                'Host-local persistent storage in GB. Minimum 10 GB.',
              examples: [20],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. May be changed via PATCH.',
              examples: ['/workspace'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-cost-center',
    title: 'Create cost center',
    operationId: 'createCostCenter',
    description:
      'Create a cost center. Creates a cost center — a named label that groups resource spend so it can be broken out in billing. Pass `resources` to attribute resources at creation time; attaching is all-or-nothing, and a resource that already belongs to another cost center is rejected rather than moved.',
    method: 'POST',
    path: '/v2/cost-centers',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateCostCenterRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CostCenterResource: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'type'],
          properties: {
            id: {
              type: 'string',
              minLength: 1,
              examples: ['p9k2m4n6q8'],
            },
            type: {
              $ref: '#/$defs/ResourceType',
            },
          },
        },
        CreateCostCenterRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['value'],
          properties: {
            value: {
              type: 'string',
              minLength: 1,
              maxLength: 50,
              pattern: '^\\s*\\S',
              description: 'Leading and trailing whitespace is trimmed.',
              examples: ['team-ml'],
            },
            resources: {
              type: 'array',
              description: 'Resources to attribute to the new cost center.',
              maxItems: 100,
              items: {
                $ref: '#/$defs/CostCenterResource',
              },
            },
          },
        },
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
      },
    },
  },
  {
    name: 'create-delegation',
    title: 'Create ECR delegation',
    operationId: 'createDelegation',
    description: 'Register an ECR delegation',
    method: 'POST',
    path: '/v2/registries/delegations',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateDelegationRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateDelegationRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['resource'],
          properties: {
            resource: {
              type: 'string',
              description: 'ECR resource ARN',
              examples: [
                'arn:aws:ecr:us-east-2:123456789012:repository/runpod/deployment',
              ],
            },
            name: {
              type: ['string', 'null'],
              description: 'Optional name for the delegation',
              examples: ['my-delegation'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-endpoint',
    title: 'Create endpoint',
    operationId: 'createEndpoint',
    description:
      "Create a serverless endpoint. BILLABLE: state the worker's hourly price (from the catalog tools) before creating. Worker hardware is one of two choices: the gpu object (gpu.pools takes serverless pool ids from the catalog, e.g. ADA_24, never display names; gpu.count sets GPUs per worker) or the cpu array of CPU flavor configurations for a CPU endpoint. type and scaling are required and fix the request-routing model. Workers cold-start on the first job: expect minutes, poll with get-job-status wait.",
    directoryDescription:
      "Create a Serverless endpoint. Billable while its workers run, at the worker's hourly price. Worker hardware is either the gpu object (gpu.pools takes Serverless pool ids such as ADA_24, and gpu.count sets GPUs per worker) or the cpu array of CPU flavor configurations. type and scaling are required and set the request-routing model. Workers cold-start on their first job, which commonly takes minutes.",
    method: 'POST',
    path: '/v2/serverless',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateEndpointRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        BaseCpuConfig: {
          type: 'object',
          required: ['id', 'vcpuCount'],
          properties: {
            id: {
              type: 'string',
              description:
                'CPU flavor identifier, as returned by GET /v2/catalog/cpus.',
              examples: ['cpu5c'],
              minLength: 1,
            },
            vcpuCount: {
              type: 'integer',
              minimum: 2,
              description:
                'Number of vCPUs. Must be valid for the selected CPU flavor and must be a power of two.',
              examples: [4],
            },
          },
        },
        BaseEndpointGpuConfig: {
          type: 'object',
          properties: {
            pools: {
              type: 'array',
              minItems: 1,
              description:
                'Serverless GPU pool IDs (the `pool` field of `list-gpu-types`). Workers are placed on whichever listed pool has capacity; narrow to specific cards with `excludedTypes`. On update, `pools` and `excludedTypes` are replaced together, so sending `pools` alone clears the exclusions.',
              items: {
                type: 'string',
              },
              examples: [['ADA_24']],
            },
            excludedTypes: {
              type: 'array',
              uniqueItems: true,
              description:
                'GPU type IDs to subtract from the selected pools — the `id` field of `list-gpu-types`, the same identifiers pods take in `gpu.id`. Workers run on every type in `pools` except these; omit to use the whole pool. A value outside `pools` is rejected. On update, restate them whenever you send `pools`, or they are cleared.',
              items: {
                type: 'string',
                pattern: '^\\s*[^-\\s]',
              },
              examples: [['NVIDIA L40']],
            },
            count: {
              type: 'integer',
              minimum: 1,
              default: 1,
              description: 'GPUs per worker',
              examples: [1],
            },
          },
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        CreateCpuConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseCpuConfig',
            },
          ],
          unevaluatedProperties: false,
        },
        CreateEndpointGpuConfig: {
          description:
            "GPU request for an endpoint create. Carries the CUDA constraints, which live here rather than at the body's top level so they are unrepresentable on a CPU endpoint.",
          allOf: [
            {
              $ref: '#/$defs/BaseEndpointGpuConfig',
            },
            {
              type: 'object',
              required: ['pools'],
              properties: {
                allowedCudaVersions: {
                  type: 'array',
                  items: {
                    type: 'string',
                    pattern: '^\\d+\\.\\d+$',
                  },
                  description:
                    "Acceptable CUDA versions for worker placement, as `major.minor`. Omit to accept any version (or inherit the template's constraint when creating from `templateId`).",
                  examples: [['12.8', '12.6']],
                },
                minCudaVersion: {
                  type: 'string',
                  pattern: '^\\d+\\.\\d+$',
                  description:
                    'Lowest acceptable CUDA version for worker placement, as `major.minor`, compared numerically rather than as a decimal — so 12.11 is above 12.2. Use this for an open-ended floor and allowedCudaVersions for an exact set.',
                  examples: ['12.1'],
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        CreateEndpointRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              if: {
                not: {
                  required: ['templateId'],
                },
              },
              then: {
                required: ['image'],
              },
            },
            {
              type: 'object',
              required: ['name', 'type', 'scaling'],
              properties: {
                gpu: {
                  $ref: '#/$defs/CreateEndpointGpuConfig',
                },
                name: {
                  type: 'string',
                  minLength: 1,
                  examples: ['my-inference'],
                },
                scaling: {
                  $ref: '#/$defs/EndpointScaling',
                },
                type: {
                  allOf: [
                    {
                      $ref: '#/$defs/EndpointType',
                    },
                  ],
                  description:
                    'Request-routing model. Required — it determines the valid scaler and request URLs, so it must be chosen explicitly on every create.',
                },
                cpu: {
                  type: 'array',
                  minItems: 1,
                  uniqueItems: true,
                  description:
                    "Eligible CPU configurations for each worker. Memory is derived from the selected flavor's catalog RAM multiplier. Exact duplicate configurations are rejected; the same flavor may be listed at different vCPU counts.",
                  items: {
                    $ref: '#/$defs/CreateCpuConfig',
                  },
                },
                dataCenterIds: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description:
                    'Preferred data centers for placement. Omit or pass an empty array to let the scheduler choose.',
                },
                flashboot: {
                  allOf: [
                    {
                      $ref: '#/$defs/FlashBoot',
                    },
                  ],
                  default: 'OFF',
                },
                networkVolumes: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description: 'Network volume IDs.',
                  deprecated: true,
                },
                mounts: {
                  $ref: '#/$defs/EndpointMountsInput',
                },
                templateId: {
                  type: 'string',
                  minLength: 1,
                  description:
                    'ID of a serverless template to base this endpoint on (must be serverless). Its container settings (image, args, disk, ports, env, registry) fill in what this body omits; body fields win, and `env` merges per key with body winning. Its allowedCudaVersions seeds `gpu.allowedCudaVersions` when the body omits it; pod-only flags are ignored. Copied once: later edits do not apply.',
                  examples: ['30zmvf89kd'],
                },
                timeout: {
                  type: 'integer',
                  default: 300000,
                },
                workers: {
                  allOf: [
                    {
                      $ref: '#/$defs/EndpointWorkers',
                    },
                  ],
                  properties: {
                    min: {
                      type: 'integer',
                      default: 0,
                    },
                    max: {
                      type: 'integer',
                      default: 3,
                    },
                    idleTimeout: {
                      type: 'integer',
                      default: 10,
                    },
                  },
                },
              },
            },
            {
              if: {
                required: ['type'],
                properties: {
                  type: {
                    const: 'LOAD_BALANCER',
                  },
                },
              },
              then: {
                properties: {
                  scaling: {
                    $ref: '#/$defs/RequestCountScaling',
                  },
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        EndpointMount: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description:
            'A volume mounted on every worker, always at `/runpod-volume`.',
          properties: {
            volumeId: {
              type: 'string',
              description:
                'ID of a NetworkVolume (under `network`) or GlobalVolume (under `global`).',
              examples: ['vol_abc'],
            },
          },
        },
        EndpointMountsInput: {
          type: 'object',
          additionalProperties: false,
          description:
            "Volumes to mount on the endpoint's workers. A `network` or `global` list that is present replaces the endpoint's current list of that kind; an empty list detaches it, and an omitted list is left unchanged.",
          properties: {
            network: {
              type: 'array',
              description: 'Network volumes, at most one per data center.',
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
            global: {
              type: 'array',
              maxItems: 1,
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
            external: {
              type: 'array',
              maxItems: 1,
              description:
                'At most one external volume. Same rules as `global`: present replaces, `[]` detaches, omitted leaves it, and it cannot be on the endpoint together with a network or global volume.',
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
          },
        },
        EndpointScaling: {
          description:
            "Autoscaling signal — a discriminated union on `type`: `QUEUE_DELAY` (queue-based endpoints only) or `REQUEST_COUNT`. The scaler is chosen independently of the endpoint's routing `type` and can be switched on update.",
          oneOf: [
            {
              $ref: '#/$defs/QueueDelayScaling',
            },
            {
              $ref: '#/$defs/RequestCountScaling',
            },
          ],
          discriminator: {
            propertyName: 'type',
            mapping: {
              QUEUE_DELAY: '#/$defs/QueueDelayScaling',
              REQUEST_COUNT: '#/$defs/RequestCountScaling',
            },
          },
        },
        EndpointType: {
          type: 'string',
          description:
            'Request-routing semantics for a serverless endpoint. `QUEUE` — submit asynchronous or synchronous jobs through the managed queue. `LOAD_BALANCER` — send requests directly to worker-defined HTTP paths.',
          enum: ['QUEUE', 'LOAD_BALANCER'],
        },
        EndpointWorkers: {
          type: 'object',
          additionalProperties: false,
          properties: {
            min: {
              type: 'integer',
              minimum: 0,
              description: 'Minimum number of workers.',
              examples: [0],
            },
            max: {
              type: 'integer',
              minimum: 0,
              description: 'Maximum number of workers.',
              examples: [5],
            },
            idleTimeout: {
              type: 'integer',
              minimum: 1,
              maximum: 3600,
              description:
                'Seconds before idle workers scale down. Not applicable to queue-based endpoints scaling on `requestCount` — rejected on create/update and omitted from responses for that combination.',
              examples: [5],
            },
            initTimeout: {
              type: ['integer', 'null'],
              minimum: 60,
              maximum: 14400,
              'x-go-type': 'nullable.Nullable[int]',
              'x-go-type-import': {
                path: 'github.com/oapi-codegen/nullable',
              },
              'x-go-type-skip-optional-pointer': true,
              description:
                'Seconds a worker may take to become ready before it is terminated and replaced. In responses, the endpoint setting, or null if none is set. In PATCH, null clears the endpoint setting so the platform default applies.',
              examples: [1800],
            },
          },
        },
        FlashBoot: {
          type: 'string',
          description:
            'FlashBoot cold-start acceleration mode. `OFF` — disabled. `FLASHBOOT` — enabled. `PRIORITY_FLASHBOOT` — enabled with priority capacity',
          enum: ['OFF', 'FLASHBOOT', 'PRIORITY_FLASHBOOT'],
        },
        QueueDelayScaling: {
          type: 'object',
          additionalProperties: false,
          description: 'Scale on queue wait time. Queue-based endpoints only.',
          required: ['type', 'queueDelay'],
          properties: {
            type: {
              type: 'string',
              description:
                'Scaler discriminator. Always `QUEUE_DELAY` for this variant.',
              enum: ['QUEUE_DELAY'],
            },
            queueDelay: {
              type: 'number',
              format: 'float',
              minimum: 0.5,
              description:
                'Adjusts the number of workers based on how long requests wait in the queue.',
              examples: [4],
            },
          },
        },
        RequestCountScaling: {
          type: 'object',
          additionalProperties: false,
          description:
            'Scale on concurrent in-flight requests per worker. Required for load-balancing endpoints; also selectable for queue-based.',
          required: ['type', 'requestCount'],
          properties: {
            type: {
              type: 'string',
              description:
                'Scaler discriminator. Always `REQUEST_COUNT` for this variant.',
              enum: ['REQUEST_COUNT'],
            },
            requestCount: {
              type: 'integer',
              minimum: 1,
              description:
                'Adjusts the number of workers based on active in-flight requests.',
              examples: [4],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-external-volume',
    title: 'Create external volume',
    operationId: 'createExternalVolume',
    description:
      'Register an external volume. Registers storage you own, such as an S3-compatible bucket, as an external volume that pods and serverless endpoints can mount. Runpod checks that the authentication can read the storage before anything is saved; rejected authentication or unreachable storage fails with `400`. Runpod never creates, empties or deletes the storage. Requires an organization account whose plan includes external volumes. Returns `201` with the registered volume, including its assigned `id`. The secret access key is never returned.',
    method: 'POST',
    path: '/v2/external-volumes',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateExternalVolumeRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateExternalVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'connection'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'Human-readable name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed.',
              examples: ['training-data'],
            },
            connection: {
              $ref: '#/$defs/ExternalVolumeConnectionInput',
            },
          },
        },
        ExternalVolumeConnectionInput: {
          description:
            "Where the volume's storage is and how to reach it — a discriminated union on `protocol`.",
          oneOf: [
            {
              $ref: '#/$defs/S3ConnectionInput',
            },
          ],
          discriminator: {
            propertyName: 'protocol',
            mapping: {
              S3: '#/$defs/S3ConnectionInput',
            },
          },
        },
        S3AccessKeyAuthenticationInput: {
          type: 'object',
          additionalProperties: false,
          required: ['type', 'accessKeyId', 'secretAccessKey'],
          description:
            'An access key pair scoped to the bucket. Runpod checks that it can list and read under the prefix before saving it.',
          properties: {
            type: {
              type: 'string',
              description:
                'Authentication discriminator. Always `ACCESS_KEY` for this variant.',
              enum: ['ACCESS_KEY'],
            },
            accessKeyId: {
              type: 'string',
              pattern: '^[^\\x00-\\x1f\\x7f"\'\\\\]+$',
              examples: ['AKIAIOSFODNN7EXAMPLE'],
            },
            secretAccessKey: {
              type: 'string',
              pattern: '^[^\\x00-\\x1f\\x7f"\'\\\\]+$',
              description: 'Write-only; never returned.',
            },
          },
        },
        S3AuthenticationInput: {
          description:
            'How Runpod authenticates to the bucket — a discriminated union on `type`.',
          oneOf: [
            {
              $ref: '#/$defs/S3AccessKeyAuthenticationInput',
            },
          ],
          discriminator: {
            propertyName: 'type',
            mapping: {
              ACCESS_KEY: '#/$defs/S3AccessKeyAuthenticationInput',
            },
          },
        },
        S3ConnectionInput: {
          type: 'object',
          additionalProperties: false,
          required: ['protocol', 'bucket', 'authentication'],
          properties: {
            protocol: {
              type: 'string',
              description:
                'Connection discriminator. Always `S3` for this variant.',
              enum: ['S3'],
            },
            bucket: {
              type: 'string',
              pattern: '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,62}$',
              description: 'Bucket name, up to 63 characters.',
              examples: ['acme-ml'],
            },
            endpointUrl: {
              type: 'string',
              pattern: '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?/?$',
              description:
                'S3 endpoint, a public HTTPS address. Omit for Amazon S3.',
              examples: ['https://s3.us-west-004.backblazeb2.com'],
            },
            region: {
              type: 'string',
              pattern: '^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$',
              description: 'Bucket region. Omit to detect it at mount.',
              examples: ['us-east-1'],
            },
            prefix: {
              type: 'string',
              maxLength: 191,
              pattern: '^[^\\x00-\\x1f\\x7f]*$',
              description:
                'Key prefix to mount as the volume root. Omit for the whole bucket. Leading and trailing slashes are dropped: `/datasets/` is stored as `datasets`.',
              examples: ['datasets'],
            },
            authentication: {
              $ref: '#/$defs/S3AuthenticationInput',
            },
          },
        },
      },
    },
  },
  {
    name: 'create-global-volume',
    title: 'Create global volume',
    operationId: 'createGlobalVolume',
    description:
      "Create a global volume: storage that mounts into Pods and Serverless workers in any data center. Only name is required; past the account's volume cap the call answers 400. With source, the volume is a fork of another global volume: as of source.snapshotId, or as it is now, which takes a snapshot of it. A fork copies no data, writes to it never reach the source, and the source and that snapshot cannot be deleted while the fork exists. To restore a snapshot, fork it under a new name: a volume is never rolled back in place. A volume has at most 100 forks and 100 snapshots, and a fork is at most 5 forks deep (400 past each); an account creates at most 100 forks an hour (429 with Retry-After). BILLABLE: a fork is a new volume that, like any global volume, bills per GB-month for stored data above the account's free 100 GB; state that before creating one.",
    directoryDescription:
      "Create a global volume: storage that mounts into Pods and Serverless workers in any data center. With source, the volume is a fork of another global volume, as of one of its snapshots or as it is now, which takes a snapshot of it. A fork copies no data, writes to it never reach the source, and the source and that snapshot cannot be deleted while the fork exists. Restoring a snapshot is a fork of it under a new name; a volume is never rolled back in place. A volume has at most 100 forks and 100 snapshots, a fork is at most 5 forks deep, and an account creates at most 100 forks an hour. A fork, like any global volume, bills per GB-month for stored data above the account's free 100 GB.",
    method: 'POST',
    path: '/v2/global-volumes',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateGlobalVolumeRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateGlobalVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'Human-readable name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed.',
              examples: ['training-data'],
            },
            source: {
              $ref: '#/$defs/GlobalVolumeSource',
            },
          },
        },
        GlobalVolumeSource: {
          type: 'object',
          additionalProperties: false,
          required: ['volumeId'],
          description:
            'Creates the volume as a fork of another global volume of the account, as it is now or as of one of its snapshots.',
          properties: {
            volumeId: {
              type: 'string',
              minLength: 1,
              description: 'The volume to fork.',
              examples: ['gsb_abc'],
            },
            snapshotId: {
              type: 'string',
              minLength: 1,
              description:
                'A snapshot of `volumeId`. Omit it to fork the volume as it is now.',
              examples: ['gvs_abc'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-global-volume-download-urls',
    title: 'Create global volume download URLs',
    operationId: 'createGlobalVolumeDownloadUrls',
    description:
      'Get signed download URLs for files on a global volume: one URL per path, in request order. This tool moves no bytes. Fetch each file yourself, outside these tools, with an HTTP GET and no Authorization header, for example curl --fail -o config.json "<url>". A URL works for any number of requests until expiresAt. Paths are not checked: a path with no file answers 404 from storage, as S3 XML, so take paths from list-global-volume-files. Up to 500 paths per call; with long paths fewer fit, and the call answers 413 without signing any. Downloads bill as Class B requests. With no shell or HTTP tool, give the user the url instead.',
    directoryDescription:
      'Return signed download URLs for files on a global volume, one per path, in request order. Each URL takes an HTTP GET with no Authorization header and works until its expiresAt. The client fetches the bytes from the URL; this operation transfers none. Paths are not checked: a path with no file answers 404 from storage, as S3 XML. Downloads bill as Class B requests.',
    method: 'POST',
    path: '/v2/global-volumes/{id}/files/download-urls',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        body: {
          $ref: '#/$defs/CreateGlobalVolumeDownloadUrlsRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        CreateGlobalVolumeDownloadUrlsRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['files'],
          properties: {
            files: {
              type: 'array',
              minItems: 1,
              maxItems: 500,
              description: 'Each path at most once.',
              items: {
                $ref: '#/$defs/GlobalVolumeDownloadFile',
              },
            },
            ttlSeconds: {
              $ref: '#/$defs/GlobalVolumeUrlTtlSeconds',
            },
          },
        },
        GlobalVolumeDownloadFile: {
          type: 'object',
          additionalProperties: false,
          required: ['path'],
          properties: {
            path: {
              $ref: '#/$defs/GlobalVolumeFilePath',
            },
          },
        },
        GlobalVolumeFilePath: {
          type: 'string',
          minLength: 1,
          maxLength: 1024,
          pattern:
            '^(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+)(/(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+))*$',
          description:
            'A file, relative to the volume root: `models/llama/config.json` is `/data/models/llama/config.json` in a pod that mounts the volume at `/data`. No leading or trailing `/`, no control characters, and no empty, `.` or `..` segment.',
          examples: ['models/llama/config.json'],
        },
        GlobalVolumeUrlTtlSeconds: {
          type: 'integer',
          minimum: 60,
          maximum: 3600,
          default: 900,
          description: 'How long each URL works, in seconds. Defaults to 900.',
          examples: [900],
        },
      },
    },
  },
  {
    name: 'create-global-volume-snapshot',
    title: 'Create global volume snapshot',
    operationId: 'createGlobalVolumeSnapshot',
    description:
      'Snapshot a global volume. Takes a snapshot of the volume as it is now. It copies no data. Send `{}` for a snapshot without a name. A volume holds up to 100 snapshots; one more answers `400`. Answers `409` when the name is taken on the volume, or when the volume cannot be snapshotted yet. Answers `403` when global volume snapshots are not enabled for the account.',
    method: 'POST',
    path: '/v2/global-volumes/{id}/snapshots',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        body: {
          $ref: '#/$defs/CreateGlobalVolumeSnapshotRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        CreateGlobalVolumeSnapshotRequest: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 63,
              pattern: '^[A-Za-z0-9][A-Za-z0-9._-]*$',
              description:
                "Optional. 1–63 letters, digits, `.`, `_` and `-`, starting with a letter or digit, and unique among the volume's snapshots.",
              examples: ['v1'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-global-volume-upload-urls',
    title: 'Create global volume upload URLs',
    operationId: 'createGlobalVolumeUploadUrls',
    description:
      'Get signed upload URLs for files on a global volume: one URL per file, up to 5 GiB each, in request order. This tool moves no bytes. Send each file yourself, outside these tools, with an HTTP client the session has: a PUT of the file to its url with exactly the listed headers and no Authorization header, for example curl --fail -T ./config.json "<url>". sizeBytes must be the file\'s exact size in bytes, read from the file. A URL works for any number of requests until expiresAt; after that, get a new one. Uploading to an existing path replaces that file, and storage answers errors on the URL as S3 XML. Up to 500 files per call; with long paths fewer fit, and the call answers 413 without signing any. Uploads bill as Class A requests, and stored data above the account\'s free 100 GB bills per GB-month. With no shell or HTTP tool, give the user the url and the command instead.',
    directoryDescription:
      "Return signed upload URLs for files on a global volume, one per file up to 5 GiB, in request order. Each URL takes an HTTP PUT of exactly the declared byte length, with the listed headers and no Authorization header, and works until its expiresAt. The client sends the bytes to the URL; this operation transfers none. Uploading to an existing path replaces the file, and storage answers errors on the URL as S3 XML. Uploads bill as Class A requests, and stored data above the account's free 100 GB bills per GB-month.",
    method: 'POST',
    path: '/v2/global-volumes/{id}/files/upload-urls',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        body: {
          $ref: '#/$defs/CreateGlobalVolumeUploadUrlsRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        CreateGlobalVolumeUploadUrlsRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['files'],
          properties: {
            files: {
              type: 'array',
              minItems: 1,
              maxItems: 500,
              description: 'Each path at most once.',
              items: {
                $ref: '#/$defs/GlobalVolumeUploadFile',
              },
            },
            ttlSeconds: {
              $ref: '#/$defs/GlobalVolumeUrlTtlSeconds',
            },
          },
        },
        GlobalVolumeFilePath: {
          type: 'string',
          minLength: 1,
          maxLength: 1024,
          pattern:
            '^(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+)(/(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+))*$',
          description:
            'A file, relative to the volume root: `models/llama/config.json` is `/data/models/llama/config.json` in a pod that mounts the volume at `/data`. No leading or trailing `/`, no control characters, and no empty, `.` or `..` segment.',
          examples: ['models/llama/config.json'],
        },
        GlobalVolumeUploadFile: {
          type: 'object',
          additionalProperties: false,
          required: ['path', 'sizeBytes'],
          properties: {
            path: {
              $ref: '#/$defs/GlobalVolumeFilePath',
            },
            sizeBytes: {
              type: 'integer',
              format: 'int64',
              minimum: 0,
              maximum: 5368709120,
              description:
                "The file's size, up to 5 GiB. The URL accepts exactly this many bytes.",
              examples: [1236],
            },
          },
        },
        GlobalVolumeUrlTtlSeconds: {
          type: 'integer',
          minimum: 60,
          maximum: 3600,
          default: 900,
          description: 'How long each URL works, in seconds. Defaults to 900.',
          examples: [900],
        },
      },
    },
  },
  {
    name: 'create-network-volume',
    title: 'Create network volume',
    operationId: 'createNetworkVolume',
    description:
      'Create a network volume. Provisions a new network volume — persistent, network-attached storage that can be mounted into pods and serverless workers. Required inputs are `name`, `size` (in GB), and `dataCenter`; an optional `type` selects the storage tier and is immutable after creation. See `CreateNetworkVolumeRequest` for the size bounds and tier options. This creates a billable persistent resource that keeps incurring storage charges until it is deleted. Returns `201` with the created network volume, including its assigned `id`.',
    method: 'POST',
    path: '/v2/network-volumes',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateNetworkVolumeRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateNetworkVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'size', 'dataCenter'],
          properties: {
            dataCenter: {
              type: 'string',
              minLength: 1,
              description: 'Data center in which to create the volume',
              examples: ['EU-RO-1'],
            },
            name: {
              type: 'string',
              minLength: 1,
              description: 'Human-readable name',
              examples: ['my-dataset'],
            },
            size: {
              type: 'integer',
              minimum: 10,
              maximum: 4096,
              description: 'Storage to allocate in GB',
              examples: [50],
            },
            type: {
              allOf: [
                {
                  $ref: '#/$defs/VolumeType',
                },
              ],
              description:
                "Storage tier for the volume. Optional. When omitted, the volume is provisioned using the requested data center's default (primary) storage tier.",
            },
          },
        },
        VolumeType: {
          type: 'string',
          description: 'Data center network volume storage type.',
          enum: ['STANDARD', 'HIGH_PERFORMANCE'],
        },
      },
    },
  },
  {
    name: 'create-organization-group',
    title: 'Create organization group',
    operationId: 'createOrganizationGroup',
    description: 'Create a group in your current organization',
    method: 'POST',
    path: '/v2/organization/groups',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateOrganizationGroupRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateOrganizationGroupRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'Group name with at least one non-whitespace character; surrounding whitespace is trimmed.',
              examples: ['Engineering'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-organization-invite',
    title: 'Create organization invite',
    operationId: 'createOrganizationInvite',
    description:
      "Invite a user to your organization. Sends an invitation to join the authenticated caller's organization and returns the pending invite; `expiresAt` is when it lapses. The invitee receives an email carrying the acceptance link, which is never returned here. Returns 409 when the address already belongs to a member or to a pending invite, or when the organization has reached its pending-invite limit; 404 when the role is unknown to the organization; and 403 when the caller does not hold every capability the role grants. Inviting requires the organization's invite-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable.",
    method: 'POST',
    path: '/v2/organization/invites',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateOrganizationInviteRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateOrganizationInviteRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['email', 'role'],
          properties: {
            email: {
              type: 'string',
              format: 'email',
              minLength: 1,
              maxLength: 254,
              description:
                'Address to invite, stored lowercased. The invitee accepts by signing in with a verified account on this address.',
              examples: ['new-member@example.com'],
            },
            role: {
              $ref: '#/$defs/OrganizationRoleInput',
            },
          },
        },
        OrganizationRoleInput: {
          type: 'object',
          description: 'An organization role to assign, by ID.',
          additionalProperties: false,
          required: ['id'],
          properties: {
            id: {
              type: 'string',
              minLength: 1,
              description:
                "Role ID, as reported on a member or an invite: `builtin:admin`, `builtin:dev`, `builtin:billing`, `builtin:basic`, or a custom role's own ID.",
              examples: ['builtin:dev'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-organization-role',
    title: 'Create organization role',
    operationId: 'createOrganizationRole',
    description:
      "Create a custom organization role. Creates a custom role in the authenticated caller's organization and returns it. Returns 409 when the organization already has a role with this name or has reached its custom-role limit; 422 when a capability is unknown or the name is reserved; and 403 when the caller does not hold every capability the role grants. Creating roles requires the organization's role-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable.",
    method: 'POST',
    path: '/v2/organization/roles',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateOrganizationRoleRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateOrganizationRoleRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'capabilities'],
          properties: {
            name: {
              $ref: '#/$defs/OrganizationRoleName',
            },
            capabilities: {
              $ref: '#/$defs/OrganizationRoleCapabilitiesInput',
            },
          },
        },
        OrganizationRoleCapabilitiesInput: {
          type: 'array',
          description:
            'What the role grants, as `FAMILY:VERB` capabilities from `get-organization-role-capabilities`. The caller must hold every capability it lists.',
          minItems: 1,
          uniqueItems: true,
          items: {
            type: 'string',
            pattern: '^[A-Z0-9_]+:[A-Z0-9_]+$',
          },
          examples: [['POD:VIEW']],
        },
        OrganizationRoleName: {
          type: 'string',
          minLength: 1,
          maxLength: 191,
          pattern: '[^\\t-\\r    -     　]',
          description:
            "Display name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed. It must be unique within the organization and cannot be a built-in role's name.",
          examples: ['Pod viewer'],
        },
      },
    },
  },
  {
    name: 'create-pod',
    title: 'Create Pod',
    operationId: 'createPod',
    description:
      'Rent a GPU/CPU pod. BILLABLE from creation until stop/terminate: state the hourly price before creating. GPU selection is the gpu object: gpu.id takes a catalog GPU type id (e.g. "NVIDIA GeForce RTX 4090"), verified via list-gpu-types, and gpu.count sets the GPU count; cloud/data-center choice constrains stock.',
    directoryDescription:
      'Create a GPU or CPU Pod. Billable from creation until it is stopped or terminated. GPU selection is the gpu object: gpu.id takes a GPU type id such as "NVIDIA GeForce RTX 4090", and gpu.count sets the number of GPUs. Cloud tier and data center choices limit which machines can host it.',
    method: 'POST',
    path: '/v2/pods',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreatePodRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        BaseCpuConfig: {
          type: 'object',
          required: ['id', 'vcpuCount'],
          properties: {
            id: {
              type: 'string',
              description:
                'CPU flavor identifier, as returned by GET /v2/catalog/cpus.',
              examples: ['cpu5c'],
              minLength: 1,
            },
            vcpuCount: {
              type: 'integer',
              minimum: 2,
              description:
                'Number of vCPUs. Must be valid for the selected CPU flavor and must be a power of two.',
              examples: [4],
            },
          },
        },
        BaseGpuConfig: {
          type: 'object',
          required: ['id'],
          properties: {
            id: {
              type: 'string',
              description: 'GPU type identifier',
              examples: ['NVIDIA GeForce RTX 4090'],
            },
            count: {
              type: 'integer',
              minimum: 1,
              maximum: 1024,
              default: 1,
              description: 'Number of GPUs',
              examples: [1],
            },
          },
        },
        BaseMounts: {
          type: 'object',
          properties: {
            persistent: {
              $ref: '#/$defs/PersistentMount',
            },
            network: {
              type: 'array',
              items: {
                $ref: '#/$defs/NetworkMount',
              },
            },
          },
        },
        Cloud: {
          type: 'string',
          description:
            'Cloud tier. `SECURE` — Runpod-owned datacenter hardware. `COMMUNITY` — community-hosted hardware',
          enum: ['SECURE', 'COMMUNITY'],
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        CreateCpuConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseCpuConfig',
            },
          ],
          unevaluatedProperties: false,
        },
        CreateGpuConfig: {
          description:
            "GPU request for a pod create. Carries the CUDA host constraints, which live here rather than at the body's top level so they are unrepresentable on a CPU pod.",
          allOf: [
            {
              $ref: '#/$defs/BaseGpuConfig',
            },
            {
              type: 'object',
              properties: {
                allowedCudaVersions: {
                  type: 'array',
                  items: {
                    type: 'string',
                    pattern: '^\\d+\\.\\d+$',
                  },
                  description:
                    'Acceptable CUDA versions for the host machine, as `major.minor`. Omit to accept any version.',
                  examples: [['12.8', '12.6']],
                },
                minCudaVersion: {
                  type: 'string',
                  pattern: '^\\d+\\.\\d+$',
                  description:
                    'Lowest acceptable CUDA version for the host machine, as `major.minor`, compared numerically rather than as a decimal — so 12.11 is above 12.2. Use this for an open-ended floor and allowedCudaVersions for an exact set.',
                  examples: ['12.1'],
                },
                minRamPerGpu: {
                  type: 'integer',
                  minimum: 1,
                  maximum: 65536,
                  description:
                    'Minimum host system RAM in GB per requested GPU. This is a placement filter, not a resource request. The actual total allocated system RAM may be higher and is returned in gpu.memory.',
                  examples: [8],
                },
                minVcpuCountPerGpu: {
                  type: 'integer',
                  minimum: 1,
                  maximum: 4096,
                  description:
                    'Minimum host vCPU count per requested GPU. This is a placement filter, not a resource request. The actual total allocated vCPU count may be higher and is returned in gpu.vcpuCount.',
                  examples: [2],
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        CreatePodRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              if: {
                not: {
                  required: ['templateId'],
                },
              },
              then: {
                required: ['image'],
              },
            },
            {
              type: 'object',
              required: ['name'],
              description:
                "Request body for creating a pod. Exactly one of `gpu` or `cpu` must be set. For CPU pods, memory is derived by the API from the selected flavor's RAM multiplier; clients provide only CPU flavor and vCPU count.",
              properties: {
                name: {
                  type: 'string',
                  minLength: 1,
                  examples: ['my-training-pod'],
                },
                cloud: {
                  allOf: [
                    {
                      $ref: '#/$defs/Cloud',
                    },
                  ],
                  default: 'SECURE',
                  description: 'Cloud tier. Defaults to `SECURE` when omitted.',
                },
                cpu: {
                  $ref: '#/$defs/CreateCpuConfig',
                },
                dataCenterIds: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description:
                    'Preferred data centers for placement. Omit or pass an empty array to let the scheduler choose.',
                  examples: [['US-TX-3']],
                },
                globalNetworking: {
                  type: 'boolean',
                  default: false,
                  description:
                    'Enable global networking, giving the pod a private IP reachable across data centers. Requires an NVIDIA GPU and a global-networking-enabled data center. See `list-data-centers` (`globalNetwork`) for eligible data centers.',
                  examples: [false],
                },
                gpu: {
                  $ref: '#/$defs/CreateGpuConfig',
                },
                mounts: {
                  $ref: '#/$defs/Mounts',
                },
                startJupyter: {
                  type: 'boolean',
                  default: false,
                  description:
                    'Create-time flag: starts JupyterLab by injecting a generated `JUPYTER_PASSWORD` environment variable, unless the request sets one. Expose `8888/http` in `ports` to reach it.',
                  examples: [true],
                },
                startSsh: {
                  type: 'boolean',
                  default: false,
                  description:
                    "Create-time flag: sets up SSH access by injecting a `PUBLIC_KEY` environment variable with your account's registered SSH keys (`update-ssh-keys`), unless the request sets one. With no registered keys it does nothing and the pod has no SSH access. Direct SSH also needs a `22/tcp` entry in `ports`.",
                  examples: [true],
                },
                templateId: {
                  type: 'string',
                  minLength: 1,
                  description:
                    "ID of a pod template to base this pod on (not a serverless one). Its container settings (image, args, disk, ports, env, registry, persistent mount) fill in what this body omits; body fields win, and `env` merges per key with body winning. A CUDA field in `gpu` replaces the template's CUDA constraint; CPU pods ignore its mount. Copied once: later template edits do not affect the pod.",
                  examples: ['30zmvf89kd'],
                },
                queue: {
                  $ref: '#/$defs/PodQueueOptions',
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        ExternalMount: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description:
            'Reference to an ExternalVolume. On a pod, the volume can be mounted, moved, or unmounted after creation (see `UpdatePodMounts`).',
          properties: {
            volumeId: {
              type: 'string',
              description: 'ID of an existing ExternalVolume.',
              examples: ['ext_abc'],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. Optional; a default is chosen for you when omitted.',
              examples: ['/data'],
            },
          },
        },
        GlobalMount: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description:
            'Reference to a GlobalVolume. Usage-billed, so it has no size. On a pod, the volume can be mounted, moved, or unmounted after creation (see `UpdatePodMounts`).',
          properties: {
            volumeId: {
              type: 'string',
              description: 'ID of an existing GlobalVolume.',
              examples: ['gsb_abc'],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. Optional; a default is chosen for you when omitted.',
              examples: ['/data'],
            },
          },
        },
        Mounts: {
          description:
            "Storage mounts for the pod: `persistent` (size + path) excludes both `network` and `global`; `network` (volumeId + path) and `global` (volumeId, optional path) take one entry each and can be combined. Every entry needs its full shape. On update, omit the field to leave the mounts as they are; the mount kind and a volume's volumeId cannot change, and mounts cannot be cleared.",
          allOf: [
            {
              $ref: '#/$defs/BaseMounts',
            },
            {
              type: 'object',
              properties: {
                network: {
                  type: 'array',
                  maxItems: 4,
                  description:
                    "Up to 4 network volumes, all in the pod's data center.",
                  items: {
                    $ref: '#/$defs/NetworkMount',
                  },
                },
                global: {
                  type: 'array',
                  maxItems: 1,
                  description:
                    'At most one global volume, with no data center constraint. Combinable with `network` but not with `persistent` (rejected): a persistent disk is dropped whenever a volume is attached. Same PATCH rules as `network`.',
                  items: {
                    $ref: '#/$defs/GlobalMount',
                  },
                },
                external: {
                  type: 'array',
                  maxItems: 1,
                  description:
                    'At most one external volume, with no data center constraint. A pod mounts at most one global or external volume, so `external` cannot be combined with `global`; it is combinable with `network` but not with `persistent` (both rejected).',
                  items: {
                    $ref: '#/$defs/ExternalMount',
                  },
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        NetworkMount: {
          type: 'object',
          required: ['volumeId', 'path'],
          additionalProperties: false,
          description:
            'Reference to a NetworkVolume. Custom paths are honored at runtime on both GPU and CPU pods. On a pod, the volume can be mounted, moved, or unmounted after creation (see `UpdatePodMounts`).',
          properties: {
            volumeId: {
              type: 'string',
              description:
                'ID of an existing NetworkVolume in the same data center as the pod.',
              examples: ['vol_xyz'],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. No default — must be specified explicitly.',
              examples: ['/runpod-volume'],
            },
          },
        },
        PersistentMount: {
          type: 'object',
          required: ['size', 'path'],
          additionalProperties: false,
          description:
            "Host-local persistent storage. Pinned to the pod's host machine — data does not survive a host failure. Disallowed on CPU pods. Mutually exclusive with NetworkMount. Deprecated: prefer NetworkMount for any data you cannot recreate.",
          properties: {
            size: {
              type: 'integer',
              minimum: 10,
              description:
                'Host-local persistent storage in GB. Minimum 10 GB.',
              examples: [20],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. May be changed via PATCH.',
              examples: ['/workspace'],
            },
          },
        },
        PodQueueAllowedHours: {
          type: 'object',
          description:
            'Hours of the day, in UTC, during which the queued pod may deploy, per weekday. Omit the object to allow any time. A weekday that is omitted is unrestricted; an empty array blocks that whole day.',
          properties: {
            monday: {
              $ref: '#/$defs/PodQueueHours',
            },
            tuesday: {
              $ref: '#/$defs/PodQueueHours',
            },
            wednesday: {
              $ref: '#/$defs/PodQueueHours',
            },
            thursday: {
              $ref: '#/$defs/PodQueueHours',
            },
            friday: {
              $ref: '#/$defs/PodQueueHours',
            },
            saturday: {
              $ref: '#/$defs/PodQueueHours',
            },
            sunday: {
              $ref: '#/$defs/PodQueueHours',
            },
          },
          unevaluatedProperties: false,
        },
        PodQueueHours: {
          type: 'array',
          items: {
            type: 'integer',
            minimum: 0,
            maximum: 23,
          },
          examples: [[9, 10, 11, 12, 13, 14, 15, 16]],
        },
        PodQueueOptions: {
          type: 'object',
          description:
            'Queue the pod for deploy-when-available instead of failing when the requested GPU has no capacity.',
          properties: {
            startsAt: {
              type: 'string',
              format: 'date-time',
              description:
                'Begin waiting at this future time instead of now. The create call then does not try to deploy first; the pod is queued at once. A time already past is a `400`.',
              examples: ['2026-06-02T08:00:00Z'],
            },
            expiresAt: {
              type: 'string',
              format: 'date-time',
              description:
                'Stop waiting at this time; the queued pod then reports `EXPIRED`. Defaults to, and is capped at, 30 days after `startsAt` (or after the request when `startsAt` is omitted). A time already past, or one not after `startsAt`, is a `400`.',
              examples: ['2026-06-03T08:00:00Z'],
            },
            allowedHours: {
              $ref: '#/$defs/PodQueueAllowedHours',
            },
            notifyEmail: {
              type: 'string',
              format: 'email',
              description:
                'Also email this address when the pod deploys, or when the queued pod fails or expires. Must be an address on your account (`422` otherwise).',
              examples: ['ops@example.com'],
            },
          },
          unevaluatedProperties: false,
        },
      },
    },
  },
  {
    name: 'create-registry',
    title: 'Create registry credential',
    operationId: 'createRegistry',
    description:
      'Create a container registry credential. Stores credentials for a private container registry. Credentials are write-only.',
    method: 'POST',
    path: '/v2/registries',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateRegistryRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateRegistryRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'username', 'password'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              examples: ['my-private-registry'],
            },
            password: {
              type: 'string',
              minLength: 1,
              maxLength: 16384,
              description:
                'Registry password (write-only, not returned in responses)',
            },
            username: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              description:
                'Registry username (write-only, not returned in responses)',
            },
          },
        },
      },
    },
  },
  {
    name: 'create-secret',
    title: 'Create secret',
    operationId: 'createSecret',
    description:
      "Create a secret. Stores a new account-scoped encrypted string. `name` must be unique across the account's secrets and is immutable; `value` is write-only and can never be read back through the API. Use the secret from pods, serverless endpoints, and templates by setting an environment variable's value to `{{ RUNPOD_SECRET_<name> }}` — Runpod substitutes the stored value when the pod or worker boots. Returns `201` with the created secret's metadata, or `409` when the name is already taken.",
    method: 'POST',
    path: '/v2/account/secrets',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateSecretRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CreateSecretRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name', 'value'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '^[a-zA-Z_][a-zA-Z0-9_.\\-/]*$',
              description:
                'Unique name for the secret — referenced from environment variables as `{{ RUNPOD_SECRET_<name> }}`; immutable after creation. Maximum 191 characters, must start with a letter or underscore, and may contain letters, digits, and `_.-/`.',
              examples: ['hf-token'],
            },
            value: {
              type: 'string',
              minLength: 1,
              maxLength: 16777216,
              description:
                'The secret value. Write-only — never returned by the API. Must be smaller than 16 MiB of UTF-8 text (strictly under 16,777,216 bytes).',
            },
            description: {
              type: 'string',
              maxLength: 65535,
              description:
                'Optional human-readable description, at most 65,535 bytes of UTF-8 text.',
              examples: ['Hugging Face read token'],
            },
          },
        },
      },
    },
  },
  {
    name: 'create-tag',
    title: 'Create tag',
    operationId: 'createTag',
    description:
      'Create a tag. Creates a tag. Pass `resources` to attach it at creation time; the tag is created and attached in one step, so if any resource cannot be attached, no tag is created.',
    method: 'POST',
    path: '/v2/tags',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateTagRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        CostCenterResource: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'type'],
          properties: {
            id: {
              type: 'string',
              minLength: 1,
              examples: ['p9k2m4n6q8'],
            },
            type: {
              $ref: '#/$defs/ResourceType',
            },
          },
        },
        CreateTagRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['key', 'value'],
          properties: {
            key: {
              $ref: '#/$defs/TagKey',
            },
            value: {
              $ref: '#/$defs/TagValue',
            },
            resources: {
              type: 'array',
              description: 'Existing resources to attach the new tag to.',
              maxItems: 100,
              items: {
                $ref: '#/$defs/CostCenterResource',
              },
            },
          },
        },
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
        TagKey: {
          type: 'string',
          minLength: 1,
          maxLength: 191,
          pattern: '[^\\t-\\r    -     　﻿]',
          not: {
            pattern: '^[\\t-\\r    -     　﻿]*[Rr][Uu][Nn][Pp][Oo][Dd]:',
          },
          description:
            'Tag key, 1–191 characters as sent, with at least one that is not whitespace. Leading and trailing whitespace is ignored. Keys under the reserved `runpod:` prefix, in any letter case, are rejected.',
          examples: ['env'],
        },
        TagValue: {
          type: 'string',
          maxLength: 191,
          description:
            'Tag value, at most 191 characters. May be empty. Stored exactly as sent, whitespace included.',
          examples: ['dev'],
        },
      },
    },
  },
  {
    name: 'create-template',
    title: 'Create template',
    operationId: 'createTemplate',
    description:
      'Create a template. Creates a reusable container-configuration preset — image, disk, ports, env, registry, and mount settings — for pods and serverless endpoints. Pass its ID as `templateId` to `createPod` or `createEndpoint`, or spread its fields into the request body directly. Returns the created template.',
    method: 'POST',
    path: '/v2/templates',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/CreateTemplateRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        CreateTemplateRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              type: 'object',
              required: ['name', 'image'],
              properties: {
                name: {
                  type: 'string',
                  minLength: 1,
                  examples: ['My PyTorch Template'],
                },
                allowedCudaVersions: {
                  type: 'array',
                  items: {
                    type: 'string',
                    pattern: '^\\d+\\.\\d+$',
                  },
                  description:
                    'Acceptable CUDA versions for containers created from this template, as `major.minor`. Omit to accept any version — see the same field on `createPod` for matching semantics.',
                  examples: [['12.8', '12.6']],
                },
                category: {
                  description: 'Optional. Defaults to `NVIDIA` when omitted.',
                  allOf: [
                    {
                      $ref: '#/$defs/TemplateCategory',
                    },
                  ],
                  default: 'NVIDIA',
                },
                mounts: {
                  $ref: '#/$defs/TemplateMounts',
                },
                public: {
                  type: 'boolean',
                  default: false,
                },
                serverless: {
                  type: 'boolean',
                  default: false,
                },
                startJupyter: {
                  type: 'boolean',
                  default: true,
                  description:
                    'Start JupyterLab in containers created from this template: injects a generated `JUPYTER_PASSWORD` environment variable, unless `env` already sets one.',
                  examples: [false],
                },
                startSsh: {
                  type: 'boolean',
                  default: true,
                  description:
                    "Provision SSH access in containers created from this template: injects a `PUBLIC_KEY` environment variable carrying the deployer's registered SSH public keys (`update-ssh-keys` — with none registered the flag does nothing), unless `env` already sets one.",
                  examples: [true],
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        PersistentMount: {
          type: 'object',
          required: ['size', 'path'],
          additionalProperties: false,
          description:
            "Host-local persistent storage. Pinned to the pod's host machine — data does not survive a host failure. Disallowed on CPU pods. Mutually exclusive with NetworkMount. Deprecated: prefer NetworkMount for any data you cannot recreate.",
          properties: {
            size: {
              type: 'integer',
              minimum: 10,
              description:
                'Host-local persistent storage in GB. Minimum 10 GB.',
              examples: [20],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. May be changed via PATCH.',
              examples: ['/workspace'],
            },
          },
        },
        TemplateCategory: {
          type: 'string',
          description:
            'Controls how the template is grouped and filtered in the Runpod console. It does not affect hardware selection, scheduling, or billing. `CPU` — CPU-only workloads. `NVIDIA` — NVIDIA GPU workloads. `AMD` — AMD GPU workloads',
          enum: ['CPU', 'NVIDIA', 'AMD'],
        },
        TemplateMounts: {
          type: 'object',
          additionalProperties: false,
          description:
            'Storage mounts for containers from this template: a single `persistent` mount only (`network` is rejected). On update, omitting `mounts` or sending `{}` leaves the existing mount unchanged.',
          properties: {
            persistent: {
              $ref: '#/$defs/PersistentMount',
            },
          },
        },
      },
    },
  },
  {
    name: 'delete-cluster',
    title: 'Delete cluster',
    operationId: 'deleteCluster',
    description:
      'Delete a cluster permanently: it terminates every member pod. Verify the id with get-cluster, and list-cluster-pods for what the delete takes down, before deleting; delete only clusters your own tool calls created in this conversation, or the one the user asked you to delete by id — a name found by listing is not attribution.',
    directoryDescription:
      'Delete an Instant Cluster permanently. Every member Pod is terminated and its container disk is lost.',
    method: 'DELETE',
    path: '/v2/clusters/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Cluster identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-cost-center',
    title: 'Delete cost center',
    operationId: 'deleteCostCenter',
    description:
      'Delete a cost center. Deletes a cost center. The delete fails with 409 while any resource is still attributed to the cost center; detach those resources first.',
    method: 'DELETE',
    path: '/v2/cost-centers/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-endpoint',
    title: 'Delete endpoint',
    operationId: 'deleteEndpoint',
    description:
      'Delete a serverless endpoint permanently and immediately. Verify the id belongs to the intended endpoint (get-endpoint) before deleting; delete only endpoints your own tool calls created in this conversation, or the one the user asked you to delete by id — a name found by listing is not attribution.',
    directoryDescription:
      'Delete a Serverless endpoint permanently and immediately.',
    method: 'DELETE',
    path: '/v2/serverless/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-external-volume',
    title: 'Delete external volume',
    operationId: 'deleteExternalVolume',
    description:
      'Unregister an external volume. Unregisters an external volume. The storage and its data are left untouched. Fails with `409` while the volume is still mounted: terminate every pod that mounts it (stopped pods count) and detach it from every serverless endpoint first. Nothing is detached or terminated on your behalf.',
    method: 'DELETE',
    path: '/v2/external-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'External volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-global-volume',
    title: 'Delete global volume',
    operationId: 'deleteGlobalVolume',
    description:
      'Delete a global volume. Permanently deletes a global volume and its stored data. Fails with `409` while the volume is still mounted: terminate every pod that mounts it (stopped pods count) and detach it from every serverless endpoint first. It also fails with `409` while volumes forked from it exist; delete them first. Nothing is detached, terminated or deleted on your behalf.',
    method: 'DELETE',
    path: '/v2/global-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-global-volume-files',
    title: 'Delete global volume files',
    operationId: 'deleteGlobalVolumeFiles',
    description:
      'Delete a file from a global volume permanently, or with recursive: true a directory and everything under it; the volume root cannot be deleted. A path without the trailing / that names no file but has files under it is that directory. A directory without recursive answers 422, and nothing at the path answers 404. Each call deletes up to 10,000 objects: while hasMore is true, call again with the same path. Verify the path with list-global-volume-files first; delete only files your own tool calls uploaded in this conversation, or the path the user asked you to delete — a path found by listing is not attribution.',
    directoryDescription:
      'Delete a file from a global volume permanently, or with recursive a directory and everything under it; the volume root cannot be deleted. Each call deletes up to 10,000 objects, and hasMore says objects remain under the path.',
    method: 'DELETE',
    path: '/v2/global-volumes/{id}/files',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'path',
        location: 'query',
      },
      {
        name: 'recursive',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        path: {
          $ref: '#/$defs/GlobalVolumePath',
          description: 'The file or directory to delete.',
          type: 'string',
        },
        recursive: {
          type: 'boolean',
          description: 'Required to delete a directory. Defaults to false.',
        },
      },
      required: ['id', 'path'],
      $defs: {
        GlobalVolumePath: {
          type: 'string',
          minLength: 1,
          maxLength: 1024,
          pattern:
            '^(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+)(/(\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+))*/?$',
          description:
            'A `GlobalVolumeFilePath` or a `GlobalVolumeDirectoryPath`, never the volume root.',
          examples: ['models/llama/'],
        },
      },
    },
  },
  {
    name: 'delete-global-volume-snapshot',
    title: 'Delete global volume snapshot',
    operationId: 'deleteGlobalVolumeSnapshot',
    description:
      'Delete a snapshot of a global volume permanently. While volumes forked from it exist, the delete answers 409 and lists them in forks; they have to be deleted first. Verify the snapshot with get-global-volume-snapshot first; delete only snapshots your own tool calls took in this conversation, or the one the user asked you to delete by id — a name found by listing is not attribution.',
    directoryDescription:
      'Delete a snapshot of a global volume permanently. While volumes forked from it exist, the delete is refused with 409 and the answer lists them in forks.',
    method: 'DELETE',
    path: '/v2/global-volumes/{id}/snapshots/{snapshotId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'snapshotId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        snapshotId: {
          type: 'string',
          description: 'Snapshot identifier',
        },
      },
      required: ['id', 'snapshotId'],
    },
  },
  {
    name: 'delete-network-volume',
    title: 'Delete network volume',
    operationId: 'deleteNetworkVolume',
    description:
      'Delete a network volume. Permanently deletes a network volume and releases its storage.',
    method: 'DELETE',
    path: '/v2/network-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Network volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-organization-group',
    title: 'Delete organization group',
    operationId: 'deleteOrganizationGroup',
    description:
      'Delete a group in your current organization. Permanently deletes the group and its group memberships. Organization members are not removed. Returns 404 when the group does not exist in your current organization, including when it has already been deleted.',
    method: 'DELETE',
    path: '/v2/organization/groups/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-organization-invite',
    title: 'Delete organization invite',
    operationId: 'deleteOrganizationInvite',
    description:
      "Cancel an organization invite. Cancels one invitation to the authenticated caller's organization; the invitee can no longer accept it. Returns 404 when the ID is unknown to the caller's organization: never issued, already accepted, already cancelled, or issued by another organization. An expired invite can still be cancelled. Cancelling invites requires the organization's invite-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable.",
    method: 'DELETE',
    path: '/v2/organization/invites/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Invite identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-organization-role',
    title: 'Delete organization role',
    operationId: 'deleteOrganizationRole',
    description:
      "Delete a custom organization role. Deletes a custom role from the authenticated caller's organization. Returns 409 while a member or a pending invite holds the role: reassign those members and cancel those invites first, since deleting never changes anyone's role. Expired invites do not block deletion. Returns 400 for a built-in role, which cannot be deleted; 404 when the ID is unknown, names another organization's role, or was already deleted. Deleting roles requires the organization's role-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable.",
    method: 'DELETE',
    path: '/v2/organization/roles/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Role identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-organization-user',
    title: 'Delete organization user',
    operationId: 'deleteOrganizationUser',
    description:
      "Remove an organization member. Removes one member from the authenticated caller's organization by user ID. Their group memberships end and the API keys attributed to them within the organization are revoked; the resources they created stay with the organization. Removing another member requires the organization's member-removal capability, which the built-in admin role holds; any member can remove themselves. The organization keeps at least one member with the built-in admin role, so removing the last one returns 409. A user who is not a member, including one from another organization, returns 404. A member without the capability removing someone else, a caller outside an organization, and a caller for whom organizations are unavailable receive 403.",
    method: 'DELETE',
    path: '/v2/organization/users/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'User identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-pod',
    title: 'Delete Pod',
    operationId: 'deletePod',
    description:
      'Terminate a pod permanently — its container disk is lost. Distinguish from stopping (pod-action stop) which releases the GPU but keeps volume data. Verify the id with get-pod first; terminate only pods your own tool calls created in this conversation, or the one the user asked you to terminate by id — a name found by listing is not attribution.',
    directoryDescription:
      'Terminate a Pod permanently. Its container disk is lost; data on an attached network volume is kept. Stopping a Pod instead releases its compute but keeps its disk.',
    method: 'DELETE',
    path: '/v2/pods/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Pod identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-queued-pod',
    title: 'Delete queued Pod',
    operationId: 'deleteQueuedPod',
    description:
      'Cancel a queued pod. Cancels a queued pod: it leaves the queue and is never deployed. A pod it already created is untouched; terminate that with `DELETE /v2/pods/{id}`. Cancelling a queued pod that already deployed, failed or expired changes nothing and still answers `204`.',
    method: 'DELETE',
    path: '/v2/queued-pods/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Queued pod identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-registry',
    title: 'Delete registry credential',
    operationId: 'deleteRegistry',
    description:
      'Delete a container registry credential. Permanently deletes a container registry credential by ID. Rejected if any pod currently uses this credential to pull its image. Templates that reference it are not part of that check — they silently lose the reference (`registry` becomes null) instead of blocking the delete.',
    method: 'DELETE',
    path: '/v2/registries/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-secret',
    title: 'Delete secret',
    operationId: 'deleteSecret',
    description:
      'Delete a secret permanently. Environment variables referencing its name ({{ RUNPOD_SECRET_<name> }}) stop resolving at the next pod or worker boot; running instances keep the value they started with. Verify the id with get-secret first; delete only secrets your own tool calls created in this conversation, or the one the user asked you to delete by id — a name found by listing is not attribution.',
    directoryDescription:
      'Delete a secret permanently. Environment variables that reference it ({{ RUNPOD_SECRET_<name> }}) stop resolving at the next Pod or worker boot; running instances keep the value they started with.',
    method: 'DELETE',
    path: '/v2/account/secrets/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Secret identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-tag',
    title: 'Delete tag',
    operationId: 'deleteTag',
    description:
      "Delete a tag. Deletes a tag and removes it from every resource it is attached to. The resources themselves are unchanged, and nothing needs to be detached first. Returns 404 when the tag does not exist, is already deleted, is not the caller's, or is reserved: a cost center ID is a reserved tag, so delete it through `DELETE /v2/cost-centers/{id}`.",
    method: 'DELETE',
    path: '/v2/tags/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete-template',
    title: 'Delete template',
    operationId: 'deleteTemplate',
    description:
      'Delete a template permanently. Verify with get-template first; a template referenced by a live endpoint should not be deleted.',
    directoryDescription:
      'Delete a template permanently. An endpoint that references the template can stop working once it is deleted.',
    method: 'DELETE',
    path: '/v2/templates/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'detach-cost-center-resource',
    title: 'Detach cost center resource',
    operationId: 'detachCostCenterResource',
    description:
      "Remove a resource from a cost center. Removes a resource's attribution to a cost center. The resource itself is untouched. Returns 404 when the cost center does not exist or the resource is not attributed to it, so repeating a DELETE that succeeded returns 404.",
    method: 'DELETE',
    path: '/v2/cost-centers/{id}/{resourceType}/{resourceId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'resourceType',
        location: 'path',
      },
      {
        name: 'resourceId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
        resourceType: {
          $ref: '#/$defs/ResourceType',
          description: 'Kind of resource.',
          type: 'string',
        },
        resourceId: {
          type: 'string',
          minLength: 1,
          description: 'Resource identifier.',
        },
      },
      required: ['id', 'resourceType', 'resourceId'],
      $defs: {
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
      },
    },
  },
  {
    name: 'detach-tag-resource',
    title: 'Detach tag resource',
    operationId: 'detachTagResource',
    description:
      "Remove a tag from a resource. Removes a tag from one resource. The tag, the resource and the tag's other attachments are untouched. Returns 404 when the tag does not exist, is not the caller's, or is reserved (a cost center); when the resource does not carry it, so repeating a DELETE that succeeded returns 404; or when the resource is not the caller's to change. The detail names that last resource as `{resourceType}/{resourceId}`.",
    method: 'DELETE',
    path: '/v2/tags/{id}/resources/{resourceType}/{resourceId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'resourceType',
        location: 'path',
      },
      {
        name: 'resourceId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
        resourceType: {
          $ref: '#/$defs/ResourceType',
          description: 'Kind of resource.',
          type: 'string',
        },
        resourceId: {
          type: 'string',
          minLength: 1,
          description: 'Resource identifier.',
        },
      },
      required: ['id', 'resourceType', 'resourceId'],
      $defs: {
        ResourceType: {
          type: 'string',
          description:
            'Kind of resource a cost center or tag can be attached to.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS_ENDPOINT', 'NETWORK_VOLUME'],
        },
      },
    },
  },
  {
    name: 'exec-pod',
    title: 'Run a command in a Pod',
    operationId: 'execPod',
    description:
      'Run one command inside a running Pod\'s container and get stdout, stderr and the exit code back. No SSH key, public IP or exposed port is needed. command is an argv array run without a shell: pass ["sh", "-c", "..."] for pipes, redirects, globs or &&. One call waits at most timeoutSeconds (1-25, default 20). A command still running then is stopped and the result says timedOut (processes it started can keep running, and on a Pod with a sandboxed runtime so does the command): never count on a command outliving its call. The stop can also fail, and timedOut does not say so: before repeating a command that is not safe to run twice, check that it is no longer running, e.g. with ps in a later call. For anything longer (model downloads, pip installs, builds), start it detached and log to a file, e.g. ["sh", "-c", "nohup wget -c -O /workspace/m.safetensors URL > /tmp/dl.log 2>&1 &"] or tmux new-session -d where the image has tmux, then check progress with later calls (ls -la, du -h, tail /tmp/dl.log). stdout and stderr are each capped at 1 MiB (truncated true). Right after a create, the Pod can answer 404 "Pod not found" for about 10 seconds even with the right id, then 409 "Pod container is starting" while its container starts, even once get-pod says RUNNING: retry in about 10 seconds, a few times at most. A Pod that is not running answers 409 "Pod is not running". A host not yet updated for exec answers 503. Reaches only Pods owned by the API key\'s own account. Commands can change or delete data in the Pod: run write commands only for what the user asked.',
    directoryDescription:
      'Run one command inside a running Pod\'s container and return stdout, stderr and the exit code. The command is an argv array run without a shell. One call waits at most timeoutSeconds (1-25, default 20); a command still running then is stopped (processes it started, and on a Pod with a sandboxed runtime the command itself, can keep running), and the result says timedOut. The stop can also fail, and timedOut does not say so: the command can still be running when the next call starts, and repeating it then runs two copies at once; ps in a later call shows whether it is still running. A process the command starts in the background, with nohup or in a detached tmux session, keeps running after the call returns. stdout and stderr are each capped at 1 MiB. A Pod whose container is still starting, which can last past the Pod reporting RUNNING, answers 409 "Pod container is starting, retry shortly". A Pod that is not running also answers 409, and a host not yet updated for exec answers 503. Reaches only Pods owned by the caller\'s own account. The command can change or delete data in the Pod.',
    method: 'POST',
    path: '/v2/pods/{id}/exec',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Pod identifier',
        },
        body: {
          $ref: '#/$defs/PodExecRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        PodExecRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['command'],
          properties: {
            command: {
              type: 'array',
              minItems: 1,
              maxItems: 256,
              prefixItems: [
                {
                  type: 'string',
                  minLength: 1,
                  maxLength: 4096,
                  pattern: '^[^\\x00]*[^\\t-\\r    -     　\\x00][^\\x00]*$',
                },
              ],
              items: {
                type: 'string',
                maxLength: 4096,
                pattern: '^[^\\x00]*$',
              },
              description:
                'Command to run, as an argv array of 1-256 arguments of at most 4096 characters each. It is run directly, never through a shell; for pipes, redirects or globbing pass `["sh", "-c", "..."]`.',
              examples: [
                ['nvidia-smi', '--query-gpu=name,memory.used', '--format=csv'],
              ],
            },
            timeoutSeconds: {
              type: 'integer',
              minimum: 1,
              maximum: 25,
              default: 20,
              description:
                'How long the call waits for the command to finish, in seconds. A command still running at this point returns with `timedOut: true`.',
              examples: [10],
            },
            cwd: {
              type: 'string',
              pattern: '^/[^\\x00-\\x1f\\x7f]*$',
              maxLength: 1024,
              description:
                "Absolute working directory for the command, at most 1024 characters and without control characters. Defaults to the image's `WORKDIR`.",
              examples: ['/workspace'],
            },
            env: {
              type: 'object',
              maxProperties: 64,
              propertyNames: {
                type: 'string',
                minLength: 1,
                maxLength: 256,
                pattern: '^[^=\\x00]+$',
              },
              additionalProperties: {
                type: 'string',
                maxLength: 16384,
                pattern: '^[^\\x00]*$',
              },
              description:
                "Up to 64 environment variables added to the container's environment for this command only. A name is 1-256 characters and must not contain `=` or a NUL character; a value is at most 16384 characters and must not contain a NUL character.",
              examples: [
                {
                  HF_HOME: '/workspace/hf',
                },
              ],
            },
          },
        },
      },
    },
  },
  {
    name: 'get-account',
    title: 'Get account',
    operationId: 'getAccount',
    description:
      'Get your account. Returns the account the API key belongs to.',
    method: 'GET',
    path: '/v2/account',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get-account-limits',
    title: 'Get account limits',
    operationId: 'getAccountLimits',
    description:
      'Get account limits. Returns the limits that apply to the account this request acts for. A create or resume that would go past a limit is refused. Not available for organizations (403).',
    method: 'GET',
    path: '/v2/account/limits',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get-balance',
    title: 'Get balance',
    operationId: 'getBalance',
    description:
      'Get the account balance. Returns the balance of the account this request acts for: your own account, the team selected for the request, or your organization. An organization with no billing account answers 404.',
    method: 'GET',
    path: '/v2/billing/balance',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get-catalog-repo',
    title: 'Get catalog repo',
    operationId: 'getCatalogRepo',
    description:
      'Get a Hub repo. Returns one repo with its listed release, including the GPUs, disk and environment variables the release deploys with. Read the README at `GET /v2/catalog/repos/{id}/readme`.',
    method: 'GET',
    path: '/v2/catalog/repos/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Repo ID, as returned by `list-catalog-repos`.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-catalog-repo-readme',
    title: 'Get catalog repo readme',
    operationId: 'getCatalogRepoReadme',
    description:
      "Get a Hub repo README. Returns the README of the repo's listed release as raw Markdown. Returns `404` when the repo does not exist or its release has no README.",
    method: 'GET',
    path: '/v2/catalog/repos/{id}/readme',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    textResponse: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Repo ID, as returned by `list-catalog-repos`.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-catalog-template',
    title: 'Get catalog template',
    operationId: 'getCatalogTemplate',
    description:
      "Get a public template. Returns one public template. This covers every public template, including ones the list leaves out: your own, and ones below the list's quality bar. For a versioned line, `versions` lists every version with its tags. The top-level fields are the requested tag's when you ask by tag ID, and the first current tag's when you ask by line ID. A line ID resolves only while the line has a current tag; its published tags resolve regardless, with `currentVersion` null when nothing is current.",
    method: 'GET',
    path: '/v2/catalog/templates/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            "A template ID from `list-public-templates`, a versioned line's ID, or any of its tags' IDs.",
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-cluster',
    title: 'Get cluster',
    operationId: 'getCluster',
    description:
      'Get a cluster. Returns a single cluster by ID. The pods field is an aggregate summary (total + count by status); fetch the member pods themselves from /v2/clusters/{id}/pods.',
    method: 'GET',
    path: '/v2/clusters/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Cluster identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-cost-center',
    title: 'Get cost center',
    operationId: 'getCostCenter',
    description:
      "Get a cost center. Returns one cost center. Its attributed resources are listed by `GET /v2/cost-centers/{id}/resources`. Returns 404 when the cost center does not exist or is not the caller's.",
    method: 'GET',
    path: '/v2/cost-centers/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-cpu-type',
    title: 'Get CPU type',
    operationId: 'getCpuType',
    description:
      'Get a CPU type. Returns a single CPU type with pricing. Availability details are included only when requested with include=AVAILABILITY, which requires `product` — stock differs by product context.',
    method: 'GET',
    path: '/v2/catalog/cpus/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'vcpuCount',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        include: {
          type: 'array',
          maxItems: 1,
          items: {
            $ref: '#/$defs/CatalogInclude',
          },
          description:
            'Comma-separated optional expansions; see `CatalogInclude` for the supported values.',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/CpuProduct',
          },
          example: ['POD', 'SERVERLESS'],
          description:
            'Comma-separated availability product contexts. Supported values for CPUs: POD, SERVERLESS. Required with include=AVAILABILITY, and valid only with it (400 either way). There is no default: availability differs by product.',
        },
        vcpuCount: {
          type: 'integer',
          minimum: 2,
          description:
            'Availability vCPU count. Valid only with include=AVAILABILITY. Must be a power of two.',
        },
      },
      required: ['id'],
      $defs: {
        CatalogInclude: {
          type: 'string',
          description:
            'Catalog include expansion. `AVAILABILITY` is the only supported value.',
          enum: ['AVAILABILITY'],
        },
        CpuProduct: {
          type: 'string',
          description:
            'CPU catalog product availability context. Availability is product-specific, so this is required whenever availability is requested.',
          enum: ['POD', 'SERVERLESS'],
        },
      },
    },
  },
  {
    name: 'get-data-center',
    title: 'Get data center',
    operationId: 'getDataCenter',
    description:
      'Get a data center. Returns a single data center. Availability is included only when requested with include=GPU_AVAILABILITY or include=CPU_AVAILABILITY.',
    method: 'GET',
    path: '/v2/catalog/datacenters/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        include: {
          type: 'array',
          items: {
            $ref: '#/$defs/DataCenterInclude',
          },
          example: ['GPU_AVAILABILITY'],
          description:
            'Comma-separated optional expansions. Supported value: GPU_AVAILABILITY, CPU_AVAILABILITY.',
        },
      },
      required: ['id'],
      $defs: {
        DataCenterInclude: {
          type: 'string',
          description: 'Data center catalog availability expansion.',
          enum: ['GPU_AVAILABILITY', 'CPU_AVAILABILITY'],
        },
      },
    },
  },
  {
    name: 'get-endpoint',
    title: 'Get endpoint',
    operationId: 'getEndpoint',
    description:
      'Get a serverless endpoint. Returns a single serverless endpoint by ID.',
    method: 'GET',
    path: '/v2/serverless/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-endpoint-build',
    title: 'Get endpoint build',
    operationId: 'getEndpointBuild',
    description:
      "Get a serverless endpoint build. Returns one of the endpoint's GitHub builds by id, regardless of age — no need to page through `GET /v2/serverless/{id}/builds` to reach it.",
    method: 'GET',
    path: '/v2/serverless/{id}/builds/{buildId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'buildId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        buildId: {
          type: 'string',
          description:
            "GitHub build identifier (from `list-endpoint-builds` or a release's `buildId`)",
        },
      },
      required: ['id', 'buildId'],
    },
  },
  {
    name: 'get-endpoint-cold-start-metrics',
    title: 'Get endpoint cold start metrics',
    operationId: 'getEndpointColdStartMetrics',
    description:
      "Get serverless endpoint cold start metrics. Returns the cold start series shown on the endpoint's Metrics tab in the console. **Window.** `startTime` is inclusive and `endTime` is exclusive. Both are optional: `endTime` defaults to now and `startTime` to 24 hours before `endTime`, rounded down to the start of an `interval` bucket. An `endTime` in the future is treated as now. Metrics are kept for 90 days, so `startTime` must be within the last 90 days. **Interval.** Each record covers one `interval`-sized bucket, aligned to UTC. Records are oldest first. **Sparse series.** Buckets with no activity are omitted, not zero-filled, so `records` can be shorter than the number of buckets in the window, or empty. **Units.** `durationMs` is how long each cold start took, in milliseconds.",
    method: 'GET',
    path: '/v2/serverless/{id}/metrics/cold-starts',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'interval',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'api',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the window (RFC 3339), inclusive. Defaults to 24 hours before endTime, rounded down to the start of an interval bucket. Must be within the last 90 days.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the window (RFC 3339), exclusive. Defaults to now; a future value is treated as now.',
        },
        interval: {
          $ref: '#/$defs/EndpointMetricsInterval',
          description: 'Bucket size. Defaults to 1h.',
          type: 'string',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
      },
      required: ['id'],
      $defs: {
        EndpointMetricsInterval: {
          type: 'string',
          enum: ['1m', '5m', '15m', '30m', '1h', '6h', '12h', '1d'],
          default: '1h',
          description: 'Bucket size for endpoint metrics.',
        },
      },
    },
  },
  {
    name: 'get-endpoint-request-metrics',
    title: 'Get endpoint request metrics',
    operationId: 'getEndpointRequestMetrics',
    description:
      "Get serverless endpoint request metrics. Returns the request series shown on the endpoint's Metrics tab in the console. **Window.** `startTime` is inclusive and `endTime` is exclusive. Both are optional: `endTime` defaults to now and `startTime` to 24 hours before `endTime`, rounded down to the start of an `interval` bucket. An `endTime` in the future is treated as now. Metrics are kept for 90 days, so `startTime` must be within the last 90 days. **Interval.** Each record covers one `interval`-sized bucket, aligned to UTC. Records are oldest first. **Sparse series.** Buckets with no activity are omitted, not zero-filled, so `records` can be shorter than the number of buckets in the window, or empty. **Units.** Durations are milliseconds. `executionTimeMs` is the time a worker spent running a request; `delayTimeMs` is the time a request waited in the queue before a worker picked it up.",
    method: 'GET',
    path: '/v2/serverless/{id}/metrics/requests',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'interval',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'api',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the window (RFC 3339), inclusive. Defaults to 24 hours before endTime, rounded down to the start of an interval bucket. Must be within the last 90 days.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the window (RFC 3339), exclusive. Defaults to now; a future value is treated as now.',
        },
        interval: {
          $ref: '#/$defs/EndpointMetricsInterval',
          description: 'Bucket size. Defaults to 1h.',
          type: 'string',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
      },
      required: ['id'],
      $defs: {
        EndpointMetricsInterval: {
          type: 'string',
          enum: ['1m', '5m', '15m', '30m', '1h', '6h', '12h', '1d'],
          default: '1h',
          description: 'Bucket size for endpoint metrics.',
        },
      },
    },
  },
  {
    name: 'get-endpoint-worker-metrics',
    title: 'Get endpoint worker metrics',
    operationId: 'getEndpointWorkerMetrics',
    description:
      "Get serverless endpoint worker metrics. Returns the worker state series shown on the endpoint's Metrics tab in the console. For the current worker list, use `GET /v2/serverless/{id}/workers`. **Window.** `startTime` is inclusive and `endTime` is exclusive. Both are optional: `endTime` defaults to now and `startTime` to 24 hours before `endTime`, rounded down to the start of an `interval` bucket. An `endTime` in the future is treated as now. Metrics are kept for 90 days, so `startTime` must be within the last 90 days. **Interval.** Each record covers one `interval`-sized bucket, aligned to UTC. Records are oldest first. **Sparse series.** Buckets with no activity are omitted, not zero-filled, so `records` can be shorter than the number of buckets in the window, or empty. **Snapshots.** Each record holds the last worker-count snapshot in its bucket, as point-in-time counts.",
    method: 'GET',
    path: '/v2/serverless/{id}/metrics/workers',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'interval',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'api',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the window (RFC 3339), inclusive. Defaults to 24 hours before endTime, rounded down to the start of an interval bucket. Must be within the last 90 days.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the window (RFC 3339), exclusive. Defaults to now; a future value is treated as now.',
        },
        interval: {
          $ref: '#/$defs/EndpointMetricsInterval',
          description: 'Bucket size. Defaults to 1h.',
          type: 'string',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
      },
      required: ['id'],
      $defs: {
        EndpointMetricsInterval: {
          type: 'string',
          enum: ['1m', '5m', '15m', '30m', '1h', '6h', '12h', '1d'],
          default: '1h',
          description: 'Bucket size for endpoint metrics.',
        },
      },
    },
  },
  {
    name: 'get-external-volume',
    title: 'Get external volume',
    operationId: 'getExternalVolume',
    description:
      'Get an external volume. Returns a single external volume by ID.',
    method: 'GET',
    path: '/v2/external-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'External volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-global-volume',
    title: 'Get global volume',
    operationId: 'getGlobalVolume',
    description: 'Get a global volume. Returns a single global volume by ID.',
    method: 'GET',
    path: '/v2/global-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-global-volume-snapshot',
    title: 'Get global volume snapshot',
    operationId: 'getGlobalVolumeSnapshot',
    description:
      'Get a snapshot of a global volume. Returns one snapshot of the volume. Answers `403` when global volume snapshots are not enabled for the account.',
    method: 'GET',
    path: '/v2/global-volumes/{id}/snapshots/{snapshotId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'snapshotId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        snapshotId: {
          type: 'string',
          description: 'Snapshot identifier',
        },
      },
      required: ['id', 'snapshotId'],
    },
  },
  {
    name: 'get-gpu-type',
    title: 'Get GPU type',
    operationId: 'getGpuType',
    description:
      'Get a GPU type. Returns a single GPU type with pricing. Availability details are included only when requested with include=AVAILABILITY, which requires `product` — stock differs by product context.',
    method: 'GET',
    path: '/v2/catalog/gpus/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'count',
        location: 'query',
      },
      {
        name: 'cloud',
        location: 'query',
      },
      {
        name: 'countryCodes',
        location: 'query',
        explode: false,
      },
      {
        name: 'cudaVersions',
        location: 'query',
        explode: false,
      },
      {
        name: 'minCudaVersion',
        location: 'query',
      },
      {
        name: 'minVcpuCountPerGpu',
        location: 'query',
      },
      {
        name: 'minRamPerGpu',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        include: {
          type: 'array',
          maxItems: 1,
          items: {
            $ref: '#/$defs/CatalogInclude',
          },
          description:
            'Comma-separated optional expansions; see `CatalogInclude` for the supported values.',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/Product',
          },
          description:
            'Comma-separated availability product contexts. Supported values: POD, CLUSTER, SERVERLESS. Required with include=AVAILABILITY, and valid only with it (400 either way).',
        },
        count: {
          type: 'integer',
          minimum: 1,
          default: 1,
          description:
            'GPU count for availability and lowest-price calculations. Valid only with include=AVAILABILITY. Defaults to 1.',
        },
        cloud: {
          $ref: '#/$defs/GpuCloudFilter',
          description:
            'Cloud type for availability and lowest-price calculations. Valid only with include=AVAILABILITY. Supported values: SECURE, COMMUNITY. Default when omitted: SECURE.',
          type: 'string',
        },
        countryCodes: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^[A-Z]{2}$',
          },
          description:
            'Comma-separated ISO 3166-1 alpha-2 country codes, uppercase, to constrain availability to — e.g. FR or FR,DE. Values within this filter use OR semantics. Valid only with include=AVAILABILITY; a malformed entry is a 422.',
        },
        cudaVersions: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^\\d+\\.\\d+$',
          },
          description:
            'Comma-separated CUDA versions to scope availability and lowest-price calculations to, matched exactly. Format: major.minor, e.g. 12.8 — a bare major is rejected here because it identifies no version.',
        },
        minCudaVersion: {
          type: 'string',
          pattern: '^\\d+(\\.\\d+)?$',
          description:
            'Lowest acceptable CUDA version to scope availability and lowest-price calculations to, compared numerically.',
        },
        minVcpuCountPerGpu: {
          type: 'integer',
          minimum: 1,
          maximum: 4096,
          description:
            "Minimum host vCPUs per GPU for availability filtering, multiplied by `count` to match pod create's placement. Requires include=AVAILABILITY.",
        },
        minRamPerGpu: {
          type: 'integer',
          minimum: 1,
          maximum: 65536,
          description:
            "Minimum host system RAM (GB) per GPU for availability filtering, multiplied by `count` to match pod create's placement. This is host RAM, not the GPU VRAM in `memory`. Requires include=AVAILABILITY.",
        },
      },
      required: ['id'],
      $defs: {
        CatalogInclude: {
          type: 'string',
          description:
            'Catalog include expansion. `AVAILABILITY` is the only supported value.',
          enum: ['AVAILABILITY'],
        },
        GpuCloudFilter: {
          type: 'string',
          description: 'GPU availability cloud filter.',
          enum: ['SECURE', 'COMMUNITY'],
        },
        Product: {
          type: 'string',
          description:
            'Catalog product availability context. Availability is product-specific, so this is required whenever availability is requested.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS'],
        },
      },
    },
  },
  {
    name: 'get-network-volume',
    title: 'Get network volume',
    operationId: 'getNetworkVolume',
    description: 'Get a network volume. Returns a single network volume by ID.',
    method: 'GET',
    path: '/v2/network-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Network volume identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-organization',
    title: 'Get organization',
    operationId: 'getOrganization',
    description:
      "Get your current organization. Returns the authenticated caller's current organization. Organization context comes from the caller's membership; no selector is required. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get-organization-group',
    title: 'Get organization group',
    operationId: 'getOrganizationGroup',
    description:
      'Get a group in your current organization. Returns the group without its members. Returns 404 when the ID is unknown or belongs to another organization, or when the caller does not belong to an organization.',
    method: 'GET',
    path: '/v2/organization/groups/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-organization-invite',
    title: 'Get organization invite',
    operationId: 'getOrganizationInvite',
    description:
      "Get a pending organization invite. Returns one pending invitation to the authenticated caller's organization. Only unexpired invites are pending: an invite that has expired, been accepted or been revoked returns 404, as does an ID from another organization. Reading invites requires the organization's invite-management capability, which the built-in admin role holds; other members receive 403. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/invites/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Invite identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-organization-role',
    title: 'Get organization role',
    operationId: 'getOrganizationRole',
    description:
      "Get an organization role. Returns one role a member or invite of the authenticated caller's organization can hold: a built-in role, or one of the organization's custom roles. Returns 404 when the ID is unknown or names another organization's custom role, or when the caller does not belong to an organization; 403 when the caller may not view the organization's roles or organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/roles/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Role identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-organization-role-capabilities',
    title: 'Get organization role capabilities',
    operationId: 'getOrganizationRoleCapabilities',
    description:
      "List grantable role capabilities. Returns the capabilities a custom role can grant, grouped by family: each capability is a family and one of its verbs, written `FAMILY:VERB`. This is the set role creation accepts, not filtered to the caller's own access; saving a role also requires the caller to hold every capability it grants. `family` and `verb` narrow the result and apply together; with neither, the whole catalog is returned. Reading the catalog requires organization membership; other callers receive 403.",
    method: 'GET',
    path: '/v2/organization/roles/capabilities',
    params: [
      {
        name: 'family',
        location: 'query',
        explode: false,
      },
      {
        name: 'verb',
        location: 'query',
        explode: false,
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        family: {
          type: 'array',
          items: {
            type: 'string',
          },
          description:
            'Only return these capability families, matched exactly. Comma-separated; a family matching any listed value is returned. An empty value is ignored.',
        },
        verb: {
          type: 'array',
          items: {
            type: 'string',
          },
          description:
            'Only return these verbs, matched exactly. Comma-separated. Each family lists only the requested verbs it has, and a family with none of them is left out. An empty value is ignored.',
        },
      },
    },
  },
  {
    name: 'get-organization-user',
    title: 'Get organization user',
    operationId: 'getOrganizationUser',
    description:
      "Get an organization member. Returns one member of the authenticated caller's organization by user ID, with the role they hold. Any member can read it. A user who is not a member, including one from another organization, returns 404. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/users/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'User identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-pod',
    title: 'Get Pod',
    operationId: 'getPod',
    description: 'Get a pod. Returns a single pod by ID.',
    method: 'GET',
    path: '/v2/pods/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Pod identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-public-template-readme',
    title: 'Get public template readme',
    operationId: 'getPublicTemplateReadme',
    description:
      "Get a public template README. Returns the README of a public catalog template as raw Markdown. `id` is a template ID, a versioned tag's ID or a versioned line's `versionedTemplateId`. A line returns its own README, or its current tag's when it has none. Only public templates are served. Returns `404` when the template does not exist, is not public, or has no README. Use `GET /v2/templates/{id}/readme` for your private templates.",
    method: 'GET',
    path: '/v2/catalog/templates/{id}/readme',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    textResponse: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-queued-pod',
    title: 'Get queued Pod',
    operationId: 'getQueuedPod',
    description:
      'Get a queued pod. Returns a single queued pod by ID. Poll it after a `202` from `createPod`: `status` moves from `QUEUED` to `DEPLOYED` (with `podId`), `FAILED` (with `failureReason`), `EXPIRED`, or `CANCELLED`.',
    method: 'GET',
    path: '/v2/queued-pods/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Queued pod identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-registry',
    title: 'Get registry credential',
    operationId: 'getRegistry',
    description:
      'Get a container registry credential. Returns a single container registry credential by ID. `username` and `password` are never included in the response — credentials are write-only, matching `createRegistry`.',
    method: 'GET',
    path: '/v2/registries/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-secret',
    title: 'Get secret',
    operationId: 'getSecret',
    description:
      "Get a secret. Returns a single secret's metadata by ID. The value is write-only and never returned.",
    method: 'GET',
    path: '/v2/account/secrets/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Secret identifier',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-ssh-keys',
    title: 'Get SSH keys',
    operationId: 'getSshKeys',
    description:
      "List registered SSH public keys. Returns the account's registered SSH public keys — the keys provisioned into pods created with `startSsh` and used to authenticate the SSH connections reported in a pod's `ssh` block.",
    method: 'GET',
    path: '/v2/account/ssh-keys',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get-tag',
    title: 'Get tag',
    operationId: 'getTag',
    description:
      "Get a tag. Returns one tag. Its ID stays the same when the key or value changes. Returns 404 when the tag does not exist, is deleted, is not the caller's, or is reserved: a cost center ID is a reserved tag, so read it through `GET /v2/cost-centers/{id}`.",
    method: 'GET',
    path: '/v2/tags/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-template',
    title: 'Get template',
    operationId: 'getTemplate',
    description:
      'Get a template. Returns the full configuration of a single template by ID. Serves both templates you own and public catalog templates — everything you can read. Updates and deletes remain restricted to templates you own.',
    method: 'GET',
    path: '/v2/templates/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'get-template-readme',
    title: 'Get template readme',
    operationId: 'getTemplateReadme',
    description:
      "Get a template README. Returns the template's README as raw Markdown. Serves the same templates as `GET /v2/templates/{id}`: templates you own and public catalog templates. Returns `404` when the template does not exist, is not readable by you, or has no README.",
    method: 'GET',
    path: '/v2/templates/{id}/readme',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    textResponse: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-audit-logs',
    title: 'List audit logs',
    operationId: 'listAuditLogs',
    description:
      "List audit logs. Returns the account's audit trail, newest first, cursor-paginated. Each entry records who acted (`actorId`, `email`), what they did (`action`), to which resource (`resourceType`, `resourceId`), and the details of the change (`value`). When the caller belongs to an organization the trail is the organization's, and `actorIds` narrows it to specific members; otherwise it is the trail of the account the request acts for. Filters combine with AND. Entries older than the account's audit log retention window are not returned, and an account whose plan does not include audit logs is answered 403.",
    directoryDescription:
      "List the account's audit trail, newest first. Results are cursor-paginated and record the actor, action, resource, timestamp, and change details. Filters include actor IDs, actions, time range, and text search. The account's retention window and plan determine which entries are available.",
    method: 'GET',
    path: '/v2/audit-logs',
    params: [
      {
        name: 'actorIds',
        location: 'query',
        explode: false,
      },
      {
        name: 'actions',
        location: 'query',
        explode: false,
      },
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'search',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'auditLogs',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        actorIds: {
          type: 'array',
          items: {
            type: 'string',
          },
          description:
            'Only return entries performed by these users. Comma-separated user IDs. Available to organization accounts only; a personal or team account is answered 400.',
        },
        actions: {
          type: 'array',
          items: {
            type: 'string',
          },
          description:
            'Only return entries whose `action` is one of these names, matched exactly as recorded. Comma-separated.',
        },
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            "Earliest instant to include, inclusive (RFC 3339). The account's audit log retention window still applies: entries that have aged out are not returned even when this reaches further back.",
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Latest instant to include, inclusive (RFC 3339). Must be after `startTime` when both are given; 400 otherwise.',
        },
        search: {
          type: 'string',
          minLength: 1,
          description:
            'Case-insensitive substring match against `email`, `resourceType`, `resourceId`, `action` and `value`; `actorId` is not searched. Surrounding whitespace is ignored.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-billing',
    title: 'List billing',
    operationId: 'listBilling',
    description:
      "Get aggregated billing history. Returns time-bucketed total spend across all billable Runpod resources for the authenticated user. Use startTime/endTime with bucketSize for an explicit range, or lastN with bucketSize for the most recent buckets. Each record reports one bucket's total plus pod, serverless, storage, public endpoint, and Instant Cluster cost components. The metadata block echoes the resolved query window, record count, and totals across all returned buckets.",
    method: 'GET',
    path: '/v2/billing',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-catalog-repos',
    title: 'List catalog repos',
    operationId: 'listCatalogRepos',
    description:
      'List Hub repos. Returns Hub repos: GitHub repositories Runpod builds into images you can deploy. Open one with `GET /v2/catalog/repos/{id}` for its listed release and deploy defaults. Without `search`, repos are ordered most deployed first.',
    method: 'GET',
    path: '/v2/catalog/repos',
    params: [
      {
        name: 'search',
        location: 'query',
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'minReliability',
        location: 'query',
      },
      {
        name: 'category',
        location: 'query',
      },
      {
        name: 'tags',
        location: 'query',
        explode: false,
      },
      {
        name: 'source',
        location: 'query',
      },
      {
        name: 'owner',
        location: 'query',
      },
      {
        name: 'orderBy',
        location: 'query',
      },
      {
        name: 'orderDirection',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'repos',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        search: {
          type: 'string',
          minLength: 1,
          maxLength: 200,
          description:
            'Search text, matched case-insensitively. Every word must match.',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/HubProduct',
          },
          description:
            'Only return items that deploy to one of these products. Comma-separated.',
        },
        minReliability: {
          type: 'number',
          format: 'double',
          minimum: 0,
          maximum: 1,
          description:
            'Only return items whose `health.reliability` is at least this value. Unscored items are excluded when this is set.',
        },
        category: {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          description:
            'Only return items in this category, matched exactly and case-insensitively.',
        },
        tags: {
          type: 'array',
          items: {
            type: 'string',
            minLength: 1,
          },
          description:
            'Only return items carrying every one of these tags, matched exactly and case-insensitively. Comma-separated.',
        },
        source: {
          type: 'string',
          enum: ['official', 'community'],
          description:
            '`official` returns repos Runpod publishes (see `official` on the repo). `community` returns the rest. Omit for all.',
        },
        owner: {
          type: 'string',
          minLength: 1,
          maxLength: 100,
          description:
            'Only return repos from this GitHub owner, matched exactly and case-insensitively.',
        },
        orderBy: {
          $ref: '#/$defs/CatalogOrderBy',
          description:
            'Defaults to `RELEVANCE` when `search` is set and `POPULAR` otherwise. `RELEVANCE` without `search` is rejected.',
          type: 'string',
        },
        orderDirection: {
          $ref: '#/$defs/CatalogOrderDirection',
          description:
            'Sort direction. Defaults to `ASC` for `orderBy=NAME` and `DESC` otherwise.',
          type: 'string',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      $defs: {
        CatalogOrderBy: {
          type: 'string',
          description:
            '`RELEVANCE` orders by search match and is only valid with `search`.',
          enum: ['RELEVANCE', 'POPULAR', 'UPDATED', 'HEALTH', 'NAME'],
        },
        CatalogOrderDirection: {
          type: 'string',
          description: 'Sort direction.',
          enum: ['ASC', 'DESC'],
        },
        HubProduct: {
          type: 'string',
          description: 'Where a catalog item deploys.',
          enum: ['POD', 'SERVERLESS'],
        },
      },
    },
  },
  {
    name: 'list-cluster-billing',
    title: 'List cluster billing',
    operationId: 'listClusterBilling',
    description:
      'Get cluster billing history. Returns Cluster billing history for the authenticated user, split into time buckets by startTime/endTime with bucketSize or by lastN recent buckets. Use clusterId to filter to one cluster; without it, records are emitted per cluster per bucket. Each record includes GPU compute, disk, inter-node networking, and total amounts. Clusters are GPU-only, so no CPU cost component is returned.',
    method: 'GET',
    path: '/v2/billing/clusters',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
      {
        name: 'clusterId',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        clusterId: {
          type: 'string',
          description: 'Filter to a specific cluster.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-cluster-pods',
    title: 'List cluster Pods',
    operationId: 'listClusterPods',
    description:
      "List a cluster's pods. Returns the full member pods of a cluster. The cluster summary (`GET /v2/clusters/{id}`) carries only aggregate pod counts; this endpoint returns each member as a complete Pod object.",
    method: 'GET',
    path: '/v2/clusters/{id}/pods',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'pods',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Cluster identifier',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-clusters',
    title: 'List clusters',
    operationId: 'listClusters',
    description:
      'List clusters. Returns clusters owned by the authenticated user, cursor-paginated newest-first.',
    method: 'GET',
    path: '/v2/clusters',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'clusters',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-cost-center-resources',
    title: 'List cost center resources',
    operationId: 'listCostCenterResources',
    description:
      "List a cost center's resources. Returns the resources attributed to one cost center, cursor-paginated. Each entry is the `{type}/{id}` pair `DELETE /v2/cost-centers/{id}/{resourceType}/{resourceId}` takes. A cost center with nothing attributed returns an empty list; one that does not exist or is not the caller's returns 404.",
    method: 'GET',
    path: '/v2/cost-centers/{id}/resources',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'resources',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-cost-centers',
    title: 'List cost centers',
    operationId: 'listCostCenters',
    description:
      "List cost centers. Returns the caller's cost centers, cursor-paginated newest-first.",
    method: 'GET',
    path: '/v2/cost-centers',
    params: [
      {
        name: 'search',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'costCenters',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        search: {
          type: 'string',
          minLength: 1,
          description: 'Case-insensitive substring match against `value`.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-cpu-types',
    title: 'List CPU types',
    operationId: 'listCpuTypes',
    description:
      'List CPU types. Returns available CPU flavors. Availability is included only when requested with include=AVAILABILITY, which requires `product` — stock differs by product context.',
    method: 'GET',
    path: '/v2/catalog/cpus',
    params: [
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'vcpuCount',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'cpus',
      paged: 'memory',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        include: {
          type: 'array',
          maxItems: 1,
          items: {
            $ref: '#/$defs/CatalogInclude',
          },
          description:
            'Comma-separated optional expansions; see `CatalogInclude` for the supported values.',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/CpuProduct',
          },
          example: ['POD', 'SERVERLESS'],
          description:
            'Comma-separated availability product contexts. Supported values for CPUs: POD, SERVERLESS. Required with include=AVAILABILITY, and valid only with it (400 either way). There is no default: availability differs by product.',
        },
        vcpuCount: {
          type: 'integer',
          minimum: 2,
          description:
            'Availability vCPU count. Valid only with include=AVAILABILITY. Must be a power of two.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        CatalogInclude: {
          type: 'string',
          description:
            'Catalog include expansion. `AVAILABILITY` is the only supported value.',
          enum: ['AVAILABILITY'],
        },
        CpuProduct: {
          type: 'string',
          description:
            'CPU catalog product availability context. Availability is product-specific, so this is required whenever availability is requested.',
          enum: ['POD', 'SERVERLESS'],
        },
      },
    },
  },
  {
    name: 'list-data-centers',
    title: 'List data centers',
    operationId: 'listDataCenters',
    description:
      'List data centers. Returns available data center locations with region, compliance, supported network volume tiers, and global networking support. Use include=GPU_AVAILABILITY or include=CPU_AVAILABILITY to add per-resource availability arrays to each data center. The regions, networkVolumeTypes, compliance, and globalNetwork query parameters filter the list before it is returned.',
    method: 'GET',
    path: '/v2/catalog/datacenters',
    params: [
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
      {
        name: 'regions',
        location: 'query',
        explode: false,
      },
      {
        name: 'networkVolumeTypes',
        location: 'query',
        explode: false,
      },
      {
        name: 'compliance',
        location: 'query',
        explode: false,
      },
      {
        name: 'globalNetwork',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'dataCenters',
      paged: 'memory',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        include: {
          type: 'array',
          items: {
            $ref: '#/$defs/DataCenterInclude',
          },
          example: ['GPU_AVAILABILITY'],
          description:
            'Comma-separated optional expansions. Supported value: GPU_AVAILABILITY, CPU_AVAILABILITY.',
        },
        regions: {
          type: 'array',
          items: {
            $ref: '#/$defs/DataCenterRegion',
          },
          example: ['EUROPE', 'ASIA'],
          description:
            'Comma-separated DataCenterRegion enum values. Values within this filter use OR semantics. Different filter families combine with AND.',
        },
        networkVolumeTypes: {
          type: 'array',
          items: {
            $ref: '#/$defs/VolumeType',
          },
          example: ['STANDARD', 'HIGH_PERFORMANCE'],
          description:
            'Comma-separated volume types. Supported values: STANDARD, HIGH_PERFORMANCE. Values within this filter use AND semantics; volumes=STANDARD,HIGH_PERFORMANCE requires both storage types. Different filter families combine with AND.',
        },
        compliance: {
          type: 'array',
          items: {
            $ref: '#/$defs/Compliance',
          },
          example: ['GDPR', 'SOC_2_TYPE_2'],
          description:
            'Comma-separated Compliance enum values. Values within this filter use AND semantics; compliance=GDPR,SOC_2_TYPE_2 requires both certifications. Different filter families combine with AND.',
        },
        globalNetwork: {
          type: 'boolean',
          description:
            'Filter by global networking support. true returns only data centers that support global networking; false only those that do not. Different filter families combine with AND.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        Compliance: {
          type: 'string',
          description: 'Compliance certifications.',
          enum: [
            'GDPR',
            'ISO_IEC_27001',
            'ISO_14001',
            'PCI_DSS',
            'HITRUST',
            'SOC_1_TYPE_2',
            'SOC_2_TYPE_2',
            'SOC_3_TYPE_2',
            'ITAR',
            'FISMA_HIGH',
            'HIPAA',
            'RENEWABLE',
          ],
        },
        DataCenterInclude: {
          type: 'string',
          description: 'Data center catalog availability expansion.',
          enum: ['GPU_AVAILABILITY', 'CPU_AVAILABILITY'],
        },
        DataCenterRegion: {
          type: 'string',
          description: 'Continental region containing the data center.',
          examples: ['EUROPE'],
          enum: [
            'NORTH_AMERICA',
            'SOUTH_AMERICA',
            'EUROPE',
            'ASIA',
            'MIDDLE_EAST',
            'AFRICA',
            'OCEANIA',
            'ANTARCTICA',
            'UNKNOWN',
          ],
        },
        VolumeType: {
          type: 'string',
          description: 'Data center network volume storage type.',
          enum: ['STANDARD', 'HIGH_PERFORMANCE'],
        },
      },
    },
  },
  {
    name: 'list-delegations',
    title: 'List ECR delegations',
    operationId: 'listDelegations',
    description: 'List all ECR delegations',
    method: 'GET',
    path: '/v2/registries/delegations',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'delegations',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-endpoint-billing',
    title: 'List endpoint billing',
    operationId: 'listEndpointBilling',
    description:
      'Get public endpoint billing history. Returns Runpod public endpoint billing history for the authenticated user, split into time buckets by startTime/endTime with bucketSize or by lastN recent buckets. Each record reports the endpoint total for one bucket, and metadata echoes the resolved query window, record count, and total endpoint amount across all returned records.',
    method: 'GET',
    path: '/v2/billing/endpoints',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-endpoint-builds',
    title: 'List endpoint builds',
    operationId: 'listEndpointBuilds',
    description:
      "List serverless endpoint builds. Returns the endpoint's GitHub build history, newest first (Runpod GitHub-build integration), cursor-paginated. Any build can also be fetched by id via `GET /v2/serverless/{id}/builds/{buildId}`. Stream a build's logs via `/v2/serverless/{id}/builds/{buildId}/logs`.",
    method: 'GET',
    path: '/v2/serverless/{id}/builds',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'builds',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-endpoint-releases',
    title: 'List endpoint releases',
    operationId: 'listEndpointReleases',
    description:
      "List serverless endpoint releases. Returns the endpoint's release history (newest first) plus a rollout summary of how many workers are running the current version. Each release is a versioned configuration snapshot with a `diff` of what changed; build-driven releases carry a `buildId` (fetch build detail via the builds sub-routes). Releases are cursor-paginated newest-first. The rollout summary always describes the endpoint's current state, independent of the page requested.",
    method: 'GET',
    path: '/v2/serverless/{id}/releases',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'releases',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-endpoint-workers',
    title: 'List endpoint workers',
    operationId: 'listEndpointWorkers',
    description:
      "List serverless endpoint workers. Lists the active workers for a serverless endpoint. **Returns.** A `200` with a `ListEndpointWorkersResponse`: a `workers` array (one entry per active worker, each carrying its `id`, `status`, and runtime details) plus a `summary` of worker counts grouped by status. Only currently active workers are included; scaled-down workers are not returned. **How `status` is determined.** Each worker's `status` is derived by reconciling the worker pod's lifecycle status with the endpoint's live job-queue view (which workers are actively serving requests). When the job-queue view is unavailable, the response degrades gracefully: the shape is unchanged, but each `status` and the summary counts fall back to pod lifecycle alone.",
    method: 'GET',
    path: '/v2/serverless/{id}/workers',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'workers',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-external-volumes',
    title: 'List external volumes',
    operationId: 'listExternalVolumes',
    description:
      'List external volumes. Returns the external volumes registered to the authenticated account, cursor-paginated newest-first.',
    method: 'GET',
    path: '/v2/external-volumes',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'externalVolumes',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-global-volume-files',
    title: 'List global volume files',
    operationId: 'listGlobalVolumeFiles',
    description:
      'List files on a global volume. Returns the files and directories directly under `path`, or with `recursive=true` every file under it and no directory entries. Storage has no real directories: a directory is listed while a file exists under it. Answers `403` when global volume files are not enabled for the account.',
    method: 'GET',
    path: '/v2/global-volumes/{id}/files',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'path',
        location: 'query',
      },
      {
        name: 'recursive',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'entries',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        path: {
          $ref: '#/$defs/GlobalVolumeDirectoryPath',
          description: 'Directory to list. Defaults to the volume root.',
          type: 'string',
        },
        recursive: {
          type: 'boolean',
          description:
            'List every file under `path`, with no directory entries. Defaults to false.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
      $defs: {
        GlobalVolumeDirectoryPath: {
          type: 'string',
          maxLength: 1024,
          pattern:
            '^((\\.*[^./\\x00-\\x1F\\x7F][^/\\x00-\\x1F\\x7F]*|\\.\\.\\.+)/)*$',
          description:
            'A directory: a `GlobalVolumeFilePath` followed by `/`, or `""` for the volume root. The `/` counts toward the 1024 bytes.',
          examples: ['models/llama/'],
        },
      },
    },
  },
  {
    name: 'list-global-volume-forks',
    title: 'List global volume forks',
    operationId: 'listGlobalVolumeForks',
    description:
      "List volumes forked from a global volume. Returns the volumes forked directly from this one that are ready and visible to the caller, newest first. An empty list does not mean the volume can be deleted: a fork still being created or not visible to the caller blocks the delete too. The `forks` in the delete's `409` is the complete list. Answers `403` when global volume snapshots are not enabled for the account.",
    method: 'GET',
    path: '/v2/global-volumes/{id}/forks',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'globalVolumes',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-global-volume-snapshots',
    title: 'List global volume snapshots',
    operationId: 'listGlobalVolumeSnapshots',
    description:
      "List snapshots of a global volume. Returns the volume's snapshots, newest first. Answers `403` when global volume snapshots are not enabled for the account.",
    method: 'GET',
    path: '/v2/global-volumes/{id}/snapshots',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'snapshots',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-global-volume-tokens',
    title: 'List global volume tokens',
    operationId: 'listGlobalVolumeTokens',
    description:
      'List tokens issued for a global volume. Returns the session tokens and signed URL batches issued for the volume in the last 7 days, newest first, expired ones included. A new issue appears after a short delay. A signed URL batch whose record could not be written is missing; a session token is never returned without its entry. Answers `403` when global volume files are not enabled for the account.',
    method: 'GET',
    path: '/v2/global-volumes/{id}/tokens',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'tokens',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-global-volumes',
    title: 'List global volumes',
    operationId: 'listGlobalVolumes',
    description:
      'List global volumes. Returns global volumes owned by the authenticated user, cursor-paginated newest-first.',
    method: 'GET',
    path: '/v2/global-volumes',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'globalVolumes',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-gpu-types',
    title: 'List GPU types',
    operationId: 'listGpuTypes',
    description:
      'List GPU types. Returns available GPU types with pricing. Availability is included only when requested with include=AVAILABILITY, which requires `product` — stock differs by product context. With countryCodes, the list is narrowed to GPU types deployable in those countries, so "this geography + this chip" resolves in one read.',
    method: 'GET',
    path: '/v2/catalog/gpus',
    params: [
      {
        name: 'include',
        location: 'query',
        explode: false,
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'count',
        location: 'query',
      },
      {
        name: 'cloud',
        location: 'query',
      },
      {
        name: 'countryCodes',
        location: 'query',
        explode: false,
      },
      {
        name: 'cudaVersions',
        location: 'query',
        explode: false,
      },
      {
        name: 'minCudaVersion',
        location: 'query',
      },
      {
        name: 'minVcpuCountPerGpu',
        location: 'query',
      },
      {
        name: 'minRamPerGpu',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'gpus',
      paged: 'memory',
      defaultLimit: 100,
    },
    inputSchema: {
      type: 'object',
      properties: {
        include: {
          type: 'array',
          maxItems: 1,
          items: {
            $ref: '#/$defs/CatalogInclude',
          },
          description:
            'Comma-separated optional expansions; see `CatalogInclude` for the supported values.',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/Product',
          },
          description:
            'Comma-separated availability product contexts. Supported values: POD, CLUSTER, SERVERLESS. Required with include=AVAILABILITY, and valid only with it (400 either way).',
        },
        count: {
          type: 'integer',
          minimum: 1,
          default: 1,
          description:
            'GPU count for availability and lowest-price calculations. Valid only with include=AVAILABILITY. Defaults to 1.',
        },
        cloud: {
          $ref: '#/$defs/GpuCloudFilter',
          description:
            'Cloud type for availability and lowest-price calculations. Valid only with include=AVAILABILITY. Supported values: SECURE, COMMUNITY. Default when omitted: SECURE.',
          type: 'string',
        },
        countryCodes: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^[A-Z]{2}$',
          },
          description:
            'Comma-separated ISO 3166-1 alpha-2 country codes, uppercase, to constrain availability to — e.g. FR or FR,DE. Values within this filter use OR semantics. Valid only with include=AVAILABILITY; a malformed entry is a 422.',
        },
        cudaVersions: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^\\d+\\.\\d+$',
          },
          description:
            'Comma-separated CUDA versions to scope availability and lowest-price calculations to, matched exactly. Format: major.minor, e.g. 12.8 — a bare major is rejected here because it identifies no version.',
        },
        minCudaVersion: {
          type: 'string',
          pattern: '^\\d+(\\.\\d+)?$',
          description:
            'Lowest acceptable CUDA version to scope availability and lowest-price calculations to, compared numerically.',
        },
        minVcpuCountPerGpu: {
          type: 'integer',
          minimum: 1,
          maximum: 4096,
          description:
            "Minimum host vCPUs per GPU for availability filtering, multiplied by `count` to match pod create's placement. Requires include=AVAILABILITY.",
        },
        minRamPerGpu: {
          type: 'integer',
          minimum: 1,
          maximum: 65536,
          description:
            "Minimum host system RAM (GB) per GPU for availability filtering, multiplied by `count` to match pod create's placement. This is host RAM, not the GPU VRAM in `memory`. Requires include=AVAILABILITY.",
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 100,
          description:
            'Up to this many rows per page, 1-100 (default 100); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        CatalogInclude: {
          type: 'string',
          description:
            'Catalog include expansion. `AVAILABILITY` is the only supported value.',
          enum: ['AVAILABILITY'],
        },
        GpuCloudFilter: {
          type: 'string',
          description: 'GPU availability cloud filter.',
          enum: ['SECURE', 'COMMUNITY'],
        },
        Product: {
          type: 'string',
          description:
            'Catalog product availability context. Availability is product-specific, so this is required whenever availability is requested.',
          enum: ['POD', 'CLUSTER', 'SERVERLESS'],
        },
      },
    },
  },
  {
    name: 'list-network-volume-billing',
    title: 'List network volume billing',
    operationId: 'listNetworkVolumeBilling',
    description:
      'Get network volume billing history. Returns network volume billing history for the authenticated user, split into time buckets by startTime/endTime with bucketSize or by lastN recent buckets. Use networkVolumeId to filter to one volume; without it, records are emitted per volume per bucket. Each record includes standard storage, high-performance storage, and total amounts, plus the storage time and volume size billed, while metadata reports the resolved query, distinct volume count, and totals across the returned records.',
    method: 'GET',
    path: '/v2/billing/network-volumes',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
      {
        name: 'networkVolumeId',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        networkVolumeId: {
          type: 'string',
          description: 'Filter to a specific network volume.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-network-volumes',
    title: 'List network volumes',
    operationId: 'listNetworkVolumes',
    description:
      'List network volumes. Returns network volumes owned by the authenticated user, cursor-paginated newest-first.',
    method: 'GET',
    path: '/v2/network-volumes',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'networkVolumes',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-organization-group-members',
    title: 'List organization group members',
    operationId: 'listOrganizationGroupMembers',
    description:
      'List members of a group. Members are ordered newest first by membership creation time, with a unique upstream tie-breaker. Returns 404 when the group does not exist in the current organization, or when the caller does not belong to an organization.',
    method: 'GET',
    path: '/v2/organization/groups/{id}/members',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'members',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-organization-groups',
    title: 'List organization groups',
    operationId: 'listOrganizationGroups',
    description:
      'List groups in your current organization. Returns groups without their members or roles, ordered by creation time descending and then ID descending for deterministic pagination.',
    method: 'GET',
    path: '/v2/organization/groups',
    params: [
      {
        name: 'name',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'groups',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description:
            'Optional case-insensitive substring of the group name. An empty value applies no filter.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-organization-invites',
    title: 'List organization invites',
    operationId: 'listOrganizationInvites',
    description:
      "List pending organization invites. Returns the pending invitations to the authenticated caller's organization, newest first. Only unexpired invites are pending: an invite leaves the list once it is accepted, revoked or expired. Reading invites requires the organization's invite-management capability, which the built-in admin role holds; other members receive 403. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/invites',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'invites',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-organization-roles',
    title: 'List organization roles',
    operationId: 'listOrganizationRoles',
    description:
      "List organization roles. Returns every role a member or invite of the authenticated caller's organization can hold: Runpod's built-in roles and the organization's custom roles, oldest first. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/roles',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'roles',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-organization-users',
    title: 'List organization users',
    operationId: 'listOrganizationUsers',
    description:
      "List organization members. Returns every member of the authenticated caller's organization with the role each holds. Any member can read the roster. Returns 404 when the caller does not belong to an organization, or 403 when organizations are unavailable to the caller.",
    method: 'GET',
    path: '/v2/organization/users',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'users',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-pod-billing',
    title: 'List Pod billing',
    operationId: 'listPodBilling',
    description:
      'Get pod billing history. Returns pod-only billing detail for the authenticated user, split into time buckets by startTime/endTime with bucketSize or by lastN recent buckets. Use podId to narrow the response to one GPU or CPU pod; without it, records are emitted per pod per bucket; gpuTypeId narrows it to one GPU type. Each record includes podId, GPU, CPU, disk, and total amounts, plus the time and disk size billed, while metadata echoes the resolved query and totals across the pod records. Use listBilling when you need aggregate spend across every billable resource family.',
    method: 'GET',
    path: '/v2/billing/pods',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
      {
        name: 'podId',
        location: 'query',
      },
      {
        name: 'gpuTypeId',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        podId: {
          type: 'string',
          description: 'Filter to a specific pod (GPU or CPU).',
        },
        gpuTypeId: {
          type: 'string',
          description:
            'Filter to spend on one GPU type, as returned by GET /v2/catalog/gpus. CPU pods and CPU serverless workers have no GPU type, so their spend is left out when this is set.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-pods',
    title: 'List Pods',
    operationId: 'listPods',
    description:
      'List pods. Returns pods owned by the authenticated user. Cluster member pods are excluded by default; set `includeClusterPods=true` to include them (each carries a non-null `cluster` membership block). Results are cursor-paginated newest-first. The cluster-member exclusion is applied before the page is cut.',
    method: 'GET',
    path: '/v2/pods',
    params: [
      {
        name: 'includeClusterPods',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'pods',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        includeClusterPods: {
          type: 'boolean',
          default: false,
          description:
            'Include cluster member pods in the result. Defaults to false.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-public-templates',
    title: 'List public templates',
    operationId: 'listPublicTemplates',
    description:
      "List public templates. Returns the public template catalog. `source` selects which slice: `official` (the default) is Runpod-curated templates, `verified` is community templates Runpod has verified, and `community` is everything else other users have shared publicly. Both pod and serverless templates appear — use each entry's `serverless` flag to tell them apart. `registry` is always null for templates you don't own. Your own templates (public or private) are managed under `/v2/templates`; fetch any individual template — catalog or owned — via `/v2/templates/{id}`. A versioned template line appears as its current tags: each is a deployable template of its own. Without `search`, templates are ordered most deployed first: by the number of unique users who deployed them.",
    method: 'GET',
    path: '/v2/catalog/templates',
    params: [
      {
        name: 'source',
        location: 'query',
      },
      {
        name: 'search',
        location: 'query',
      },
      {
        name: 'type',
        location: 'query',
      },
      {
        name: 'product',
        location: 'query',
        explode: false,
      },
      {
        name: 'minReliability',
        location: 'query',
      },
      {
        name: 'category',
        location: 'query',
      },
      {
        name: 'orderBy',
        location: 'query',
      },
      {
        name: 'orderDirection',
        location: 'query',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'templates',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        source: {
          type: 'string',
          enum: ['official', 'verified', 'community'],
          default: 'official',
          description:
            'Which slice of the catalog to return: `official` for Runpod-curated templates (default), `verified` for Runpod-verified community templates, or `community` for all other publicly shared templates.',
        },
        search: {
          type: 'string',
          minLength: 1,
          maxLength: 200,
          description:
            'Search text, matched case-insensitively. Every word must match.',
        },
        type: {
          $ref: '#/$defs/CatalogTemplateType',
          description:
            'Only return standalone (`SINGLE`) or versioned (`VERSIONED`) templates. Omit for both.',
          type: 'string',
        },
        product: {
          type: 'array',
          items: {
            $ref: '#/$defs/HubProduct',
          },
          description:
            'Only return items that deploy to one of these products. Comma-separated.',
        },
        minReliability: {
          type: 'number',
          format: 'double',
          minimum: 0,
          maximum: 1,
          description:
            'Only return items whose `health.reliability` is at least this value. Unscored items are excluded when this is set.',
        },
        category: {
          $ref: '#/$defs/TemplateCategory',
          description: 'Only return templates in this category.',
          type: 'string',
        },
        orderBy: {
          $ref: '#/$defs/CatalogOrderBy',
          description:
            'Defaults to `RELEVANCE` when `search` is set and `POPULAR` otherwise. `RELEVANCE` without `search` is rejected.',
          type: 'string',
        },
        orderDirection: {
          $ref: '#/$defs/CatalogOrderDirection',
          description:
            'Sort direction. Defaults to `ASC` for `orderBy=NAME` and `DESC` otherwise.',
          type: 'string',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      $defs: {
        CatalogOrderBy: {
          type: 'string',
          description:
            '`RELEVANCE` orders by search match and is only valid with `search`.',
          enum: ['RELEVANCE', 'POPULAR', 'UPDATED', 'HEALTH', 'NAME'],
        },
        CatalogOrderDirection: {
          type: 'string',
          description: 'Sort direction.',
          enum: ['ASC', 'DESC'],
        },
        CatalogTemplateType: {
          type: 'string',
          description:
            "`SINGLE` is a standalone template. `VERSIONED` is a tag of a versioned template line; the list shows each line's current tags.",
          enum: ['SINGLE', 'VERSIONED'],
        },
        HubProduct: {
          type: 'string',
          description: 'Where a catalog item deploys.',
          enum: ['POD', 'SERVERLESS'],
        },
        TemplateCategory: {
          type: 'string',
          description:
            'Controls how the template is grouped and filtered in the Runpod console. It does not affect hardware selection, scheduling, or billing. `CPU` — CPU-only workloads. `NVIDIA` — NVIDIA GPU workloads. `AMD` — AMD GPU workloads',
          enum: ['CPU', 'NVIDIA', 'AMD'],
        },
      },
    },
  },
  {
    name: 'list-queued-pods',
    title: 'List queued Pods',
    operationId: 'listQueuedPods',
    description:
      "List queued pods. Returns the caller's queued pods, cursor-paginated newest-first. Every queued pod is listed whatever its `status`, so the outcome of a queued create can be read after the fact.",
    method: 'GET',
    path: '/v2/queued-pods',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'queuedPods',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'list-registries',
    title: 'List registry credentials',
    operationId: 'listRegistries',
    description:
      'List container registries. Returns all container registry credentials owned by the authenticated user.',
    method: 'GET',
    path: '/v2/registries',
    params: [],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'registries',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-secrets',
    title: 'List secrets',
    operationId: 'listSecrets',
    description:
      "List secrets. Returns the account's secrets — encrypted strings referenced from pod, serverless, and template environment variables with the `{{ RUNPOD_SECRET_<name> }}` placeholder syntax, substituted with the secret's value when the pod or worker boots. Secret values are write-only and are never returned.",
    method: 'GET',
    path: '/v2/account/secrets',
    params: [
      {
        name: 'name',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'secrets',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description:
            'When provided, returns only the secret with this name (case-insensitive).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
    },
  },
  {
    name: 'list-serverless-billing',
    title: 'List Serverless billing',
    operationId: 'listServerlessBilling',
    description:
      'Get Serverless billing history, split into time buckets: one record per endpoint per bucket. Pass lastN: 1 (or a bucketSize spanning the whole window) for one record per endpoint, and serverlessId for one endpoint. Distinct from Pod billing, which covers standalone Pods.',
    directoryDescription:
      'Get Serverless billing history, split into time buckets: one record per endpoint per bucket. lastN: 1 (or one bucket spanning the whole window) returns one record per endpoint, and serverlessId narrows it to a single endpoint. Pod billing is reported separately.',
    method: 'GET',
    path: '/v2/billing/serverless',
    params: [
      {
        name: 'startTime',
        location: 'query',
      },
      {
        name: 'endTime',
        location: 'query',
      },
      {
        name: 'bucketSize',
        location: 'query',
      },
      {
        name: 'lastN',
        location: 'query',
      },
      {
        name: 'serverlessId',
        location: 'query',
      },
      {
        name: 'gpuTypeId',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'records',
      paged: 'memory',
    },
    inputSchema: {
      type: 'object',
      properties: {
        startTime: {
          type: 'string',
          format: 'date-time',
          description:
            'Start of the billing period (RFC 3339). Defaults to 30 days ago.',
        },
        endTime: {
          type: 'string',
          format: 'date-time',
          description:
            'End of the billing period (RFC 3339), exclusive. Defaults to now. Snapped up to the end of the bucketSize bucket it lands in (unless already on a boundary) so the window aligns with the returned records.',
        },
        bucketSize: {
          $ref: '#/$defs/BillingBucketSize',
          description: 'Length of each billing time bucket. Defaults to day.',
          type: 'string',
        },
        lastN: {
          type: 'integer',
          minimum: 1,
          description:
            'Return the last N buckets of bucketSize, ending with the current (in-progress) bucket — e.g. lastN=100 with bucketSize=day is "last 100 days".',
        },
        serverlessId: {
          type: 'string',
          description: 'Filter to a specific serverless endpoint.',
        },
        gpuTypeId: {
          type: 'string',
          description:
            'Filter to spend on one GPU type, as returned by GET /v2/catalog/gpus. CPU pods and CPU serverless workers have no GPU type, so their spend is left out when this is set.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
      },
      $defs: {
        BillingBucketSize: {
          type: 'string',
          enum: ['hour', 'day', 'week', 'month', 'year'],
          default: 'day',
          description: 'Length of each billing time bucket.',
          examples: ['day'],
        },
      },
    },
  },
  {
    name: 'list-tag-resources',
    title: 'List tag resources',
    operationId: 'listTagResources',
    description:
      "List a tag's resources. Returns the resources a tag is attached to, newest attachment first, cursor-paginated. Each entry is the `{type}/{id}` pair `/v2/tags/{id}/resources/{resourceType}/{resourceId}` takes. A tag attached to nothing returns an empty list; one that does not exist, is deleted, is not the caller's, or is reserved returns 404.",
    method: 'GET',
    path: '/v2/tags/{id}/resources',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'resources',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'list-tags',
    title: 'List tags',
    operationId: 'listTags',
    description:
      "List tags. Returns the caller's tags, newest first, cursor-paginated. Tags under the reserved `runpod:` prefix, such as cost centers, are never listed.",
    method: 'GET',
    path: '/v2/tags',
    params: [
      {
        name: 'cursor',
        location: 'query',
      },
      {
        name: 'limit',
        location: 'query',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    list: {
      rows: 'tags',
      paged: 'api',
    },
    inputSchema: {
      type: 'object',
      properties: {
        cursor: {
          type: 'string',
          description:
            'pagination.nextCursor from the previous page; omit for the first page.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20,
          description:
            'Up to this many rows per page, 1-100 (default 20); a page can hold fewer.',
        },
      },
    },
  },
  {
    name: 'pod-action',
    title: 'Start, stop, restart, or terminate a Pod',
    operationId: 'podAction',
    description:
      'Trigger a pod state transition. Triggers a state transition on a pod. Send a JSON body with a single `action` field, e.g. `{ "action": "stop" }`. Valid actions: - `start` — boot a stopped pod (`EXITED` or `ERROR`) back toward `RUNNING`. - `stop` — stop a running or provisioning pod, releasing GPU/CPU compute while keeping its disk. The pod moves to `EXITED`. - `restart` — restart a `RUNNING` pod\'s container in place. - `terminate` — permanently delete the pod and release its resources (equivalent to `deletePod`). Which actions are valid depends on the pod\'s current status, and the currently permitted set is published in the pod\'s `actions` field: `RUNNING` allows `stop`/`restart`/`terminate`; `EXITED` and `ERROR` allow `start`/`terminate`; `PROVISIONING` and `STARTING` allow `stop`/`terminate`. `start`, `stop`, and `restart` return `200` with the updated pod. `terminate` returns `204` with no body. Requesting an action that is not valid for the pod\'s current status returns `409`.',
    method: 'POST',
    path: '/v2/pods/{id}/action',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        body: {
          $ref: '#/$defs/PodActionRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        PodAction: {
          type: 'string',
          description: 'State transition to trigger on a pod.',
          enum: ['start', 'stop', 'restart', 'terminate'],
        },
        PodActionRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['action'],
          properties: {
            action: {
              $ref: '#/$defs/PodAction',
            },
          },
        },
      },
    },
  },
  {
    name: 'remove-organization-group-member',
    title: 'Remove organization group member',
    operationId: 'removeOrganizationGroupMember',
    description:
      'Remove a member from a group. Removes the organization member from the group. The group and user must belong to the current organization. Returns 404 when the membership is absent, including repeated deletion, or when the group is unknown or belongs to another organization.',
    method: 'DELETE',
    path: '/v2/organization/groups/{id}/members/{userId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'userId',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
        userId: {
          type: 'string',
          minLength: 1,
          description: 'Organization member user ID.',
        },
      },
      required: ['id', 'userId'],
    },
  },
  {
    name: 'revoke-delegation',
    title: 'Revoke ECR delegation',
    operationId: 'revokeDelegation',
    description: 'Revoke an ECR delegation',
    method: 'DELETE',
    path: '/v2/registries/delegations/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'update-cluster',
    title: 'Update cluster',
    operationId: 'updateCluster',
    description:
      'Rename a cluster. Renames a cluster. This endpoint only changes the cluster name — compute shape, type, and container configuration are fixed at creation and cannot be updated.',
    method: 'PATCH',
    path: '/v2/clusters/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Cluster identifier',
        },
        body: {
          $ref: '#/$defs/UpdateClusterRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateClusterRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            'Request body for updating a cluster. Only the cluster name can be changed — this endpoint is a rename. Compute shape, type, and container configuration are fixed at creation.',
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              examples: ['renamed-cluster'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-cost-center',
    title: 'Update cost center',
    operationId: 'updateCostCenter',
    description:
      'Rename a cost center. Renames a cost center. Resources attributed to it are unaffected and follow the new name — the attribution is by identifier, not by name.',
    method: 'PATCH',
    path: '/v2/cost-centers/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Cost center identifier.',
        },
        body: {
          $ref: '#/$defs/UpdateCostCenterRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateCostCenterRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['value'],
          properties: {
            value: {
              type: 'string',
              minLength: 1,
              maxLength: 50,
              pattern: '^\\s*\\S',
              description: 'Leading and trailing whitespace is trimmed.',
              examples: ['team-ml-eu'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-endpoint',
    title: 'Update endpoint',
    operationId: 'updateEndpoint',
    description:
      "Partially update a serverless endpoint (PATCH): only fields present in the body change, omitted ones are untouched, with the exceptions below. DESTRUCTIVE GOTCHA: an env you send replaces the endpoint's env instead of merging, so a partial map drops the rest — read the endpoint first with get-endpoint and send the full env map. get-endpoint shows secret-looking values as [redacted]: never send that placeholder back, it would overwrite the secret with the literal string. Supply the real value or a {{ RUNPOD_SECRET_<name> }} reference, and ask the user when you have neither. DESTRUCTIVE GOTCHA: gpu.pools and gpu.excludedTypes are a single selection, so sending pools without excludedTypes clears any exclusions pinned elsewhere (the console or set-endpoint-gpus) — read the endpoint first with get-endpoint and resend excludedTypes if you still want them. An exclusion naming a type outside pools returns 400. A CUDA-only or count-only change does not need pools at all, so omit it unless you mean to replace the selection. Mutable fields: name, gpu, cpu, workers (min/max/idleTimeout), scaling (type plus queueDelay or requestCount), dataCenterIds, networkVolumes, timeout, flashboot, and the container settings (image, args, disk, ports, env, registry). cpu completely replaces a CPU endpoint's flavor selection. Compute family is immutable: gpu on a CPU endpoint, cpu on a GPU one, or both, returns 400. Effect timing differs by field — workers/scaling/timeout reach the autoscaler promptly, while container changes (image, env) cut a new release that rolls out as workers cycle, so in-flight workers keep the previous version. Track rollout with list-endpoint-releases.",
    directoryDescription:
      "Partially update a Serverless endpoint (PATCH): only fields present in the body change. gpu.pools and gpu.excludedTypes are one selection, so sending pools without excludedTypes clears existing exclusions; an exclusion naming a type outside pools returns 400, and a CUDA-only or count-only change does not need pools. Mutable fields: name, gpu, cpu, workers (min/max/idleTimeout), scaling (type plus queueDelay or requestCount), dataCenterIds, networkVolumes, timeout, flashboot, and the container settings (image, args, disk, ports, env, registry). cpu replaces a CPU endpoint's whole flavor selection. An env sent replaces the endpoint's whole env map, so keys left out are removed, and secret-looking env values are returned as [redacted]. The compute family is fixed: gpu on a CPU endpoint, cpu on a GPU one, or both returns 400. Worker, scaling and timeout changes apply promptly; container changes (image, env) create a new release that rolls out as workers cycle, so in-flight workers keep the previous version.",
    method: 'PATCH',
    path: '/v2/serverless/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Serverless endpoint identifier',
        },
        body: {
          $ref: '#/$defs/UpdateEndpointRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        BaseCpuConfig: {
          type: 'object',
          required: ['id', 'vcpuCount'],
          properties: {
            id: {
              type: 'string',
              description:
                'CPU flavor identifier, as returned by GET /v2/catalog/cpus.',
              examples: ['cpu5c'],
              minLength: 1,
            },
            vcpuCount: {
              type: 'integer',
              minimum: 2,
              description:
                'Number of vCPUs. Must be valid for the selected CPU flavor and must be a power of two.',
              examples: [4],
            },
          },
        },
        BaseEndpointGpuConfig: {
          type: 'object',
          properties: {
            pools: {
              type: 'array',
              minItems: 1,
              description:
                'Serverless GPU pool IDs (the `pool` field of `list-gpu-types`). Workers are placed on whichever listed pool has capacity; narrow to specific cards with `excludedTypes`. On update, `pools` and `excludedTypes` are replaced together, so sending `pools` alone clears the exclusions.',
              items: {
                type: 'string',
              },
              examples: [['ADA_24']],
            },
            excludedTypes: {
              type: 'array',
              uniqueItems: true,
              description:
                'GPU type IDs to subtract from the selected pools — the `id` field of `list-gpu-types`, the same identifiers pods take in `gpu.id`. Workers run on every type in `pools` except these; omit to use the whole pool. A value outside `pools` is rejected. On update, restate them whenever you send `pools`, or they are cleared.',
              items: {
                type: 'string',
                pattern: '^\\s*[^-\\s]',
              },
              examples: [['NVIDIA L40']],
            },
            count: {
              type: 'integer',
              minimum: 1,
              default: 1,
              description: 'GPUs per worker',
              examples: [1],
            },
          },
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        CreateCpuConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseCpuConfig',
            },
          ],
          unevaluatedProperties: false,
        },
        EndpointMount: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description:
            'A volume mounted on every worker, always at `/runpod-volume`.',
          properties: {
            volumeId: {
              type: 'string',
              description:
                'ID of a NetworkVolume (under `network`) or GlobalVolume (under `global`).',
              examples: ['vol_abc'],
            },
          },
        },
        EndpointMountsInput: {
          type: 'object',
          additionalProperties: false,
          description:
            "Volumes to mount on the endpoint's workers. A `network` or `global` list that is present replaces the endpoint's current list of that kind; an empty list detaches it, and an omitted list is left unchanged.",
          properties: {
            network: {
              type: 'array',
              description: 'Network volumes, at most one per data center.',
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
            global: {
              type: 'array',
              maxItems: 1,
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
            external: {
              type: 'array',
              maxItems: 1,
              description:
                'At most one external volume. Same rules as `global`: present replaces, `[]` detaches, omitted leaves it, and it cannot be on the endpoint together with a network or global volume.',
              items: {
                $ref: '#/$defs/EndpointMount',
              },
            },
          },
        },
        EndpointScaling: {
          description:
            "Autoscaling signal — a discriminated union on `type`: `QUEUE_DELAY` (queue-based endpoints only) or `REQUEST_COUNT`. The scaler is chosen independently of the endpoint's routing `type` and can be switched on update.",
          oneOf: [
            {
              $ref: '#/$defs/QueueDelayScaling',
            },
            {
              $ref: '#/$defs/RequestCountScaling',
            },
          ],
          discriminator: {
            propertyName: 'type',
            mapping: {
              QUEUE_DELAY: '#/$defs/QueueDelayScaling',
              REQUEST_COUNT: '#/$defs/RequestCountScaling',
            },
          },
        },
        EndpointWorkers: {
          type: 'object',
          additionalProperties: false,
          properties: {
            min: {
              type: 'integer',
              minimum: 0,
              description: 'Minimum number of workers.',
              examples: [0],
            },
            max: {
              type: 'integer',
              minimum: 0,
              description: 'Maximum number of workers.',
              examples: [5],
            },
            idleTimeout: {
              type: 'integer',
              minimum: 1,
              maximum: 3600,
              description:
                'Seconds before idle workers scale down. Not applicable to queue-based endpoints scaling on `requestCount` — rejected on create/update and omitted from responses for that combination.',
              examples: [5],
            },
            initTimeout: {
              type: ['integer', 'null'],
              minimum: 60,
              maximum: 14400,
              'x-go-type': 'nullable.Nullable[int]',
              'x-go-type-import': {
                path: 'github.com/oapi-codegen/nullable',
              },
              'x-go-type-skip-optional-pointer': true,
              description:
                'Seconds a worker may take to become ready before it is terminated and replaced. In responses, the endpoint setting, or null if none is set. In PATCH, null clears the endpoint setting so the platform default applies.',
              examples: [1800],
            },
          },
        },
        FlashBoot: {
          type: 'string',
          description:
            'FlashBoot cold-start acceleration mode. `OFF` — disabled. `FLASHBOOT` — enabled. `PRIORITY_FLASHBOOT` — enabled with priority capacity',
          enum: ['OFF', 'FLASHBOOT', 'PRIORITY_FLASHBOOT'],
        },
        QueueDelayScaling: {
          type: 'object',
          additionalProperties: false,
          description: 'Scale on queue wait time. Queue-based endpoints only.',
          required: ['type', 'queueDelay'],
          properties: {
            type: {
              type: 'string',
              description:
                'Scaler discriminator. Always `QUEUE_DELAY` for this variant.',
              enum: ['QUEUE_DELAY'],
            },
            queueDelay: {
              type: 'number',
              format: 'float',
              minimum: 0.5,
              description:
                'Adjusts the number of workers based on how long requests wait in the queue.',
              examples: [4],
            },
          },
        },
        RequestCountScaling: {
          type: 'object',
          additionalProperties: false,
          description:
            'Scale on concurrent in-flight requests per worker. Required for load-balancing endpoints; also selectable for queue-based.',
          required: ['type', 'requestCount'],
          properties: {
            type: {
              type: 'string',
              description:
                'Scaler discriminator. Always `REQUEST_COUNT` for this variant.',
              enum: ['REQUEST_COUNT'],
            },
            requestCount: {
              type: 'integer',
              minimum: 1,
              description:
                'Adjusts the number of workers based on active in-flight requests.',
              examples: [4],
            },
          },
        },
        UpdateEndpointGpuConfig: {
          description:
            'Partial GPU update — every field is optional and an omitted one is left unchanged. `pools` is optional here, so a CUDA-only change does not resend the pool list; `excludedTypes` needs `pools` in the same request, and `pools` sent alone clears the exclusions.',
          allOf: [
            {
              $ref: '#/$defs/BaseEndpointGpuConfig',
            },
            {
              type: 'object',
              dependentRequired: {
                excludedTypes: ['pools'],
              },
              properties: {
                allowedCudaVersions: {
                  type: 'array',
                  items: {
                    type: 'string',
                    pattern: '^\\d+\\.\\d+$',
                  },
                  description:
                    'Acceptable CUDA versions for worker placement, as `major.minor`. An explicit `[]` clears the constraint; omitting the field leaves it unchanged. A non-empty set cannot be sent with minCudaVersion, and setting one does not clear the other: clear the other explicitly in the same patch. Takes effect as workers are replaced.',
                },
                minCudaVersion: {
                  type: 'string',
                  pattern: '^$|^\\d+\\.\\d+$',
                  description:
                    'Lowest acceptable CUDA version for worker placement, as `major.minor`. An explicit `""` clears the floor; omitting the field leaves it unchanged. Cannot be sent with a non-empty allowedCudaVersions (an explicit `[]` there is fine); clear that explicitly in the same patch if the endpoint carries one. Takes effect as workers are replaced.',
                  examples: ['12.1'],
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
        UpdateEndpointRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              type: 'object',
              description: 'Only provided fields are changed.',
              properties: {
                cpu: {
                  type: 'array',
                  minItems: 1,
                  uniqueItems: true,
                  description:
                    'Complete replacement CPU selection. Valid only for an existing CPU endpoint; endpoint compute family cannot be changed.',
                  items: {
                    $ref: '#/$defs/CreateCpuConfig',
                  },
                },
                dataCenterIds: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description:
                    'Preferred data centers for placement. Omit or pass an empty array to let the scheduler choose.',
                },
                flashboot: {
                  $ref: '#/$defs/FlashBoot',
                },
                gpu: {
                  $ref: '#/$defs/UpdateEndpointGpuConfig',
                },
                name: {
                  type: 'string',
                  minLength: 1,
                },
                networkVolumes: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  description: 'Network volume IDs. Pass `[]` to detach.',
                  deprecated: true,
                },
                mounts: {
                  $ref: '#/$defs/EndpointMountsInput',
                },
                scaling: {
                  $ref: '#/$defs/EndpointScaling',
                },
                templateId: {
                  type: 'string',
                  description:
                    "ID of a serverless template whose container settings (image, args, disk, ports, env, registry) are applied as if sent in this PATCH body; explicit body fields win. `env` merges template and body per key (body wins) and replaces the endpoint's existing env. Applied once; must be a serverless template you can access.",
                  examples: ['30zmvf89kd'],
                },
                timeout: {
                  type: 'integer',
                },
                workers: {
                  $ref: '#/$defs/EndpointWorkers',
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
      },
    },
  },
  {
    name: 'update-external-volume',
    title: 'Update external volume',
    operationId: 'updateExternalVolume',
    description:
      'Update an external volume. Updates mutable fields on an external volume. Only provided fields are changed. The connection is fixed at registration.',
    method: 'PATCH',
    path: '/v2/external-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'External volume identifier',
        },
        body: {
          $ref: '#/$defs/UpdateExternalVolumeRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateExternalVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            'Only the provided fields are updated. At least one field must be present; an empty body is rejected. The connection is fixed at registration: register the storage again to change it.',
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'New human-readable name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed.',
              examples: ['renamed-volume'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-external-volume-authentication',
    title: 'Update external volume authentication',
    operationId: 'updateExternalVolumeAuthentication',
    description:
      "Replace an external volume's authentication. Replaces the volume's whole `authentication`, including its `type`. The new authentication is checked against the storage first; on failure the stored authentication is unchanged and the request fails with `400`. Pods and serverless workers started afterwards use the new authentication; running ones keep the old one until they restart.",
    method: 'PUT',
    path: '/v2/external-volumes/{id}/authentication',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'External volume identifier',
        },
        body: {
          $ref: '#/$defs/UpdateExternalVolumeAuthenticationRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        S3AccessKeyAuthenticationInput: {
          type: 'object',
          additionalProperties: false,
          required: ['type', 'accessKeyId', 'secretAccessKey'],
          description:
            'An access key pair scoped to the bucket. Runpod checks that it can list and read under the prefix before saving it.',
          properties: {
            type: {
              type: 'string',
              description:
                'Authentication discriminator. Always `ACCESS_KEY` for this variant.',
              enum: ['ACCESS_KEY'],
            },
            accessKeyId: {
              type: 'string',
              pattern: '^[^\\x00-\\x1f\\x7f"\'\\\\]+$',
              examples: ['AKIAIOSFODNN7EXAMPLE'],
            },
            secretAccessKey: {
              type: 'string',
              pattern: '^[^\\x00-\\x1f\\x7f"\'\\\\]+$',
              description: 'Write-only; never returned.',
            },
          },
        },
        S3AuthenticationInput: {
          description:
            'How Runpod authenticates to the bucket — a discriminated union on `type`.',
          oneOf: [
            {
              $ref: '#/$defs/S3AccessKeyAuthenticationInput',
            },
          ],
          discriminator: {
            propertyName: 'type',
            mapping: {
              ACCESS_KEY: '#/$defs/S3AccessKeyAuthenticationInput',
            },
          },
        },
        S3AuthenticationUpdate: {
          type: 'object',
          additionalProperties: false,
          required: ['protocol', 'authentication'],
          properties: {
            protocol: {
              type: 'string',
              description:
                "The volume's protocol. Always `S3` for this variant.",
              enum: ['S3'],
            },
            authentication: {
              $ref: '#/$defs/S3AuthenticationInput',
            },
          },
        },
        UpdateExternalVolumeAuthenticationRequest: {
          description:
            "The volume's new authentication, under the volume's `protocol` — a discriminated union on `protocol`.",
          oneOf: [
            {
              $ref: '#/$defs/S3AuthenticationUpdate',
            },
          ],
          discriminator: {
            propertyName: 'protocol',
            mapping: {
              S3: '#/$defs/S3AuthenticationUpdate',
            },
          },
        },
      },
    },
  },
  {
    name: 'update-global-volume',
    title: 'Update global volume',
    operationId: 'updateGlobalVolume',
    description:
      'Update a global volume. Updates mutable fields on a global volume. Only provided fields are changed.',
    method: 'PATCH',
    path: '/v2/global-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        body: {
          $ref: '#/$defs/UpdateGlobalVolumeRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateGlobalVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            'Only the provided fields are updated. At least one field must be present; an empty body is rejected.',
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'New human-readable name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed.',
              examples: ['renamed-volume'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-global-volume-snapshot',
    title: 'Update global volume snapshot',
    operationId: 'updateGlobalVolumeSnapshot',
    description:
      "Rename a snapshot of a global volume. Changes the snapshot's name; its contents never change. Volumes forked from it are unaffected. Answers `409` when the name is taken on the volume, and `403` when global volume snapshots are not enabled for the account.",
    method: 'PATCH',
    path: '/v2/global-volumes/{id}/snapshots/{snapshotId}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
      {
        name: 'snapshotId',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Global volume identifier',
        },
        snapshotId: {
          type: 'string',
          description: 'Snapshot identifier',
        },
        body: {
          $ref: '#/$defs/UpdateGlobalVolumeSnapshotRequest',
          type: 'object',
        },
      },
      required: ['id', 'snapshotId', 'body'],
      $defs: {
        UpdateGlobalVolumeSnapshotRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          properties: {
            name: {
              type: ['string', 'null'],
              minLength: 1,
              maxLength: 63,
              pattern: '^[A-Za-z0-9][A-Za-z0-9._-]*$',
              description:
                'The new name, under the rules on create. `null` removes the name.',
              examples: ['prod'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-network-volume',
    title: 'Update network volume',
    operationId: 'updateNetworkVolume',
    description:
      'Update a network volume. Updates mutable fields on a network volume. Only provided fields are changed. Note: `size` may only increase; attempts to reduce size will be rejected.',
    method: 'PATCH',
    path: '/v2/network-volumes/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Network volume identifier',
        },
        body: {
          $ref: '#/$defs/UpdateNetworkVolumeRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateNetworkVolumeRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            'Only the provided fields are updated. At least one field must be present; an empty body is rejected.',
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              description: 'New human-readable name',
              examples: ['renamed-volume'],
            },
            size: {
              type: 'integer',
              minimum: 10,
              maximum: 4096,
              description:
                'New size in GB. Must be greater than or equal to the current size — network volume storage cannot be reduced.',
              examples: [100],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-organization-group',
    title: 'Update organization group',
    operationId: 'updateOrganizationGroup',
    description: 'Rename a group in your current organization',
    method: 'PATCH',
    path: '/v2/organization/groups/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Group ID.',
        },
        body: {
          $ref: '#/$defs/UpdateOrganizationGroupRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateOrganizationGroupRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['name'],
          properties: {
            name: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              pattern: '[^\\t-\\r    -     　]',
              description:
                'Group name with at least one non-whitespace character; surrounding whitespace is trimmed.',
              examples: ['Research'],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-organization-role',
    title: 'Update organization role',
    operationId: 'updateOrganizationRole',
    description:
      "Update a custom organization role. Changes a custom role's name, its capabilities, or both, and returns the role. Sent capabilities replace the whole grant set. Returns 400 for a built-in role, which cannot be changed; 404 when the ID is unknown or names another organization's role; 403 when the caller does not hold every capability the role grants, before or after the change; 409 when the organization already has a role with the new name; and 422 when a capability is unknown or the name is reserved. Updating roles requires the organization's role-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable.",
    method: 'PATCH',
    path: '/v2/organization/roles/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Role identifier',
        },
        body: {
          $ref: '#/$defs/UpdateOrganizationRoleRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        OrganizationRoleCapabilitiesInput: {
          type: 'array',
          description:
            'What the role grants, as `FAMILY:VERB` capabilities from `get-organization-role-capabilities`. The caller must hold every capability it lists.',
          minItems: 1,
          uniqueItems: true,
          items: {
            type: 'string',
            pattern: '^[A-Z0-9_]+:[A-Z0-9_]+$',
          },
          examples: [['POD:VIEW']],
        },
        OrganizationRoleName: {
          type: 'string',
          minLength: 1,
          maxLength: 191,
          pattern: '[^\\t-\\r    -     　]',
          description:
            "Display name, 1–191 characters with at least one non-whitespace character. Leading and trailing whitespace is trimmed. It must be unique within the organization and cannot be a built-in role's name.",
          examples: ['Pod viewer'],
        },
        UpdateOrganizationRoleRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            "The fields to change; omitted fields are unchanged. `capabilities` replaces the role's whole grant set rather than adding to it.",
          properties: {
            name: {
              $ref: '#/$defs/OrganizationRoleName',
            },
            capabilities: {
              $ref: '#/$defs/OrganizationRoleCapabilitiesInput',
            },
          },
        },
      },
    },
  },
  {
    name: 'update-organization-user',
    title: 'Update organization user',
    operationId: 'updateOrganizationUser',
    description:
      "Update an organization member. Changes one member of the authenticated caller's organization by user ID: assigns a role, replaces their set of groups, or both, applied together or not at all. Send at least one field; an omitted field is left as it is, and an empty `groups` list removes the member from every group. Updating members requires the organization's member-management capability, which the built-in admin role holds; other members, and callers outside an organization, receive 403, as does a caller for whom organizations are unavailable. Returns 403 when the caller changes their own role or assigns a role granting a capability the caller lacks; 409 when the change would leave the organization without a member in the built-in admin role; and 404 when the user is not a member or the role or a group is unknown to the organization, with the detail naming which.",
    method: 'PATCH',
    path: '/v2/organization/users/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'User identifier',
        },
        body: {
          $ref: '#/$defs/UpdateOrganizationUserRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        OrganizationGroupInput: {
          type: 'object',
          description: 'An organization group, by ID.',
          additionalProperties: false,
          required: ['id'],
          properties: {
            id: {
              type: 'string',
              minLength: 1,
              description: 'Group ID.',
              examples: ['group_id_abc_123'],
            },
          },
        },
        OrganizationRoleInput: {
          type: 'object',
          description: 'An organization role to assign, by ID.',
          additionalProperties: false,
          required: ['id'],
          properties: {
            id: {
              type: 'string',
              minLength: 1,
              description:
                "Role ID, as reported on a member or an invite: `builtin:admin`, `builtin:dev`, `builtin:billing`, `builtin:basic`, or a custom role's own ID.",
              examples: ['builtin:dev'],
            },
          },
        },
        UpdateOrganizationUserRequest: {
          type: 'object',
          description:
            'Changes to a member. Send `role`, `groups`, or both; an omitted field is left as it is.',
          additionalProperties: false,
          minProperties: 1,
          properties: {
            role: {
              $ref: '#/$defs/OrganizationRoleInput',
            },
            groups: {
              type: 'array',
              description:
                "The member's groups after the change: the whole set, by ID. An empty list removes the member from every group.",
              uniqueItems: true,
              items: {
                $ref: '#/$defs/OrganizationGroupInput',
              },
            },
          },
        },
      },
    },
  },
  {
    name: 'update-pod',
    title: 'Update Pod',
    operationId: 'updatePod',
    description:
      "Update a pod. Partially updates a pod's configuration. This is a PATCH: only the fields present in the body are changed, and omitted fields are left untouched. Use empty values only when you explicitly mean to clear a field (for example, set `registry` to `null` or set `ports` to `[]`). See `UpdatePodRequest` for the full body. Mutable fields: `name`, `image`, `args`, `disk`, `ports`, `env`, `registry`, `mounts`, `locked`, and `globalNetworking`. Some changes apply immediately while others (e.g. `globalNetworking`) take effect on the pod's next start/restart, as noted on the individual fields. Volumes can be mounted, moved, or unmounted after creation through `mounts`, one entry per volume; see `UpdatePodMounts` for the rules. Pods that belong to a Cluster cannot be updated here — manage them through `/v2/clusters/{id}`. Returns `200` with the full updated pod.",
    method: 'PATCH',
    path: '/v2/pods/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Pod identifier',
        },
        body: {
          $ref: '#/$defs/UpdatePodRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        ExternalMountPatch: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description: "Mounts, moves, or unmounts the pod's external volume.",
          properties: {
            volumeId: {
              type: 'string',
              description: 'ID of an existing ExternalVolume.',
              examples: ['ext_abc'],
            },
            path: {
              type: 'string',
              minLength: 1,
              description:
                'Mount path inside the container. Optional; when mounting, a default is chosen for you if omitted.',
              examples: ['/data'],
            },
            remove: {
              type: 'boolean',
              description:
                'Unmount the volume. Cannot be combined with `path`.',
            },
          },
        },
        GlobalMountPatch: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description: "Mounts, moves, or unmounts the pod's global volume.",
          properties: {
            volumeId: {
              type: 'string',
              description: 'ID of an existing GlobalVolume.',
              examples: ['gsb_abc'],
            },
            path: {
              type: 'string',
              minLength: 1,
              description:
                'Mount path inside the container. Optional; when mounting, a default is chosen for you if omitted.',
              examples: ['/data'],
            },
            remove: {
              type: 'boolean',
              description:
                'Unmount the volume. Cannot be combined with `path`.',
            },
          },
        },
        NetworkMountPatch: {
          type: 'object',
          required: ['volumeId'],
          additionalProperties: false,
          description:
            'Mounts, moves, or unmounts one network volume. Mounting a volume the pod does not have requires `path`.',
          properties: {
            volumeId: {
              type: 'string',
              description:
                'ID of an existing NetworkVolume in the same data center as the pod.',
              examples: ['vol_xyz'],
            },
            path: {
              type: 'string',
              minLength: 1,
              description:
                'Mount path inside the container. Required when mounting; optional when moving a mounted volume.',
              examples: ['/runpod-volume'],
            },
            remove: {
              type: 'boolean',
              description:
                'Unmount the volume. Cannot be combined with `path`.',
            },
          },
        },
        PersistentMountPatch: {
          type: 'object',
          additionalProperties: false,
          description:
            "Adds the pod's volume disk, grows it, or moves it. Adding a disk requires `size`; on a pod that already has one, omitted fields are left as they are. Not available on CPU pods.",
          properties: {
            size: {
              type: 'integer',
              minimum: 10,
              description:
                'Volume disk size in GB. Can only grow; a smaller size than the current one is rejected.',
              examples: [50],
            },
            path: {
              type: 'string',
              minLength: 1,
              description: 'Mount path inside the container.',
              examples: ['/workspace'],
            },
            remove: {
              type: 'boolean',
              description:
                'Removes the volume disk. Not supported yet: `remove: true` is rejected.',
            },
          },
        },
        UpdatePodMounts: {
          type: 'object',
          additionalProperties: false,
          description:
            "Changes to a pod's mounts. Each entry names one volume by `volumeId` and changes only that volume; volumes that are not listed, and kinds that are omitted, are left as they are. Omitting `mounts` or sending `{}` changes nothing.",
          properties: {
            persistent: {
              $ref: '#/$defs/PersistentMountPatch',
            },
            network: {
              type: 'array',
              maxItems: 8,
              description:
                'Network volumes to mount, move, or unmount. Up to 8 entries, so a request can unmount 4 volumes and mount 4 others; the pod can still hold at most 4 afterwards.',
              items: {
                $ref: '#/$defs/NetworkMountPatch',
              },
            },
            global: {
              type: 'array',
              maxItems: 2,
              description:
                'Global volumes to mount, move, or unmount. Up to 2 entries, so a request can swap the global volume; the pod can still hold at most 1 afterwards.',
              items: {
                $ref: '#/$defs/GlobalMountPatch',
              },
            },
            external: {
              type: 'array',
              maxItems: 2,
              description:
                'External volumes to mount, move, or unmount. Up to 2 entries, so a request can swap the external volume. Afterwards the pod can hold at most one global or external volume.',
              items: {
                $ref: '#/$defs/ExternalMountPatch',
              },
            },
          },
        },
        UpdatePodRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              type: 'object',
              properties: {
                globalNetworking: {
                  type: 'boolean',
                  description:
                    'Enable (true) or disable (false) global networking. Takes effect on the next pod start/restart, not live. Requires an NVIDIA GPU and a global-networking-enabled data center.',
                },
                locked: {
                  type: 'boolean',
                  description:
                    'Lock the pod (true) or unlock it (false). Locked pods cannot be stopped or reset.',
                },
                mounts: {
                  $ref: '#/$defs/UpdatePodMounts',
                },
                name: {
                  type: 'string',
                  minLength: 1,
                },
                templateId: {
                  type: 'string',
                  description:
                    "ID of a pod template whose container settings (image, args, disk, ports, env, registry; not mounts) are applied as if sent in this PATCH body; explicit body fields win. `env` merges template and body per key (body wins) and replaces the pod's existing env. Applied once; must be a non-serverless template you can access.",
                  examples: ['30zmvf89kd'],
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
      },
    },
  },
  {
    name: 'update-registry',
    title: 'Update registry',
    operationId: 'updateRegistry',
    description:
      'Update a container registry credential. Replaces the username and password stored in a container registry credential. The ID and `name` stay the same, so every pod, template, and Serverless endpoint that references the credential keeps referencing it and needs no change. Send both `username` and `password`, even when only one of them changed. They are stored together and are write-only, so there is no stored value to keep for an omitted field. The new credentials apply to image pulls that start after the update. Running pods and workers keep the image they already pulled.',
    method: 'PATCH',
    path: '/v2/registries/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        body: {
          $ref: '#/$defs/UpdateRegistryRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateRegistryRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['username', 'password'],
          properties: {
            password: {
              type: 'string',
              minLength: 1,
              maxLength: 16384,
              description:
                'New registry password (write-only, not returned in responses)',
            },
            username: {
              type: 'string',
              minLength: 1,
              maxLength: 191,
              description:
                'Registry username to store with the new password (write-only, not returned in responses)',
            },
          },
        },
      },
    },
  },
  {
    name: 'update-secret',
    title: 'Update secret',
    operationId: 'updateSecret',
    description:
      "Update a secret. Rotates a secret's value and/or updates its description. Only the provided fields are changed and at least one field is required; the `name` is immutable. Pods and workers receive the new value at their next boot — running instances keep the value they were started with. When both fields are sent, the value is applied first, then the description. The two updates are not atomic: if the description update fails after the value was rotated, the response is an error but the new value has already taken effect. Send the fields in separate requests when that partial outcome matters.",
    method: 'PATCH',
    path: '/v2/account/secrets/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Secret identifier',
        },
        body: {
          $ref: '#/$defs/UpdateSecretRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        UpdateSecretRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            "Only the provided fields are updated; at least one field is required. The secret's `name` is immutable.",
          properties: {
            value: {
              type: 'string',
              minLength: 1,
              maxLength: 16777216,
              description:
                'New secret value, replacing the current one. Write-only. Must be smaller than 16 MiB of UTF-8 text (strictly under 16,777,216 bytes).',
            },
            description: {
              type: 'string',
              maxLength: 65535,
              description:
                'New human-readable description, at most 65,535 bytes of UTF-8 text. Send `""` to clear.',
            },
          },
        },
      },
    },
  },
  {
    name: 'update-ssh-keys',
    title: 'Update SSH keys',
    operationId: 'updateSshKeys',
    description:
      "Replace registered SSH public keys. Replaces the account's full set of registered SSH public keys. Existing keys not present in the request are removed; send `[]` to remove all keys. Keys take effect for pods created afterwards with `startSsh` — running pods are not updated.",
    method: 'PUT',
    path: '/v2/account/ssh-keys',
    params: [],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        body: {
          $ref: '#/$defs/UpdateSshKeysRequest',
          type: 'object',
        },
      },
      required: ['body'],
      $defs: {
        UpdateSshKeysRequest: {
          type: 'object',
          additionalProperties: false,
          required: ['keys'],
          properties: {
            keys: {
              type: 'array',
              items: {
                type: 'string',
                pattern: '^(ssh|ecdsa|sk)-[^\\s]+ [^\\s]+([ \\t][^\\n\\r]*)?$',
              },
              description:
                'The full set of SSH public keys to register — this is a complete replacement, not a merge. Each entry is an authorized_keys-style line: `<type> <base64-key> [comment]`, e.g. from `~/.ssh/id_ed25519.pub`. Send `[]` to remove all keys.',
              examples: [
                [
                  'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILXGDN/SclOozk1xsDztpmhGiKkkrfQB9SKoO8dSIQQZ me@example.com',
                ],
              ],
            },
          },
        },
      },
    },
  },
  {
    name: 'update-tag',
    title: 'Update tag',
    operationId: 'updateTag',
    description:
      "Update a tag. Changes a tag's key, value, or both. The tag keeps its ID and stays attached to the same resources. Returns 404 when the tag does not exist or is not the caller's.",
    method: 'PATCH',
    path: '/v2/tags/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Tag identifier.',
        },
        body: {
          $ref: '#/$defs/UpdateTagRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        TagKey: {
          type: 'string',
          minLength: 1,
          maxLength: 191,
          pattern: '[^\\t-\\r    -     　﻿]',
          not: {
            pattern: '^[\\t-\\r    -     　﻿]*[Rr][Uu][Nn][Pp][Oo][Dd]:',
          },
          description:
            'Tag key, 1–191 characters as sent, with at least one that is not whitespace. Leading and trailing whitespace is ignored. Keys under the reserved `runpod:` prefix, in any letter case, are rejected.',
          examples: ['env'],
        },
        TagValue: {
          type: 'string',
          maxLength: 191,
          description:
            'Tag value, at most 191 characters. May be empty. Stored exactly as sent, whitespace included.',
          examples: ['dev'],
        },
        UpdateTagRequest: {
          type: 'object',
          additionalProperties: false,
          minProperties: 1,
          description:
            'The fields to change; omitted fields are unchanged. Resources the tag is attached to stay attached.',
          properties: {
            key: {
              $ref: '#/$defs/TagKey',
            },
            value: {
              $ref: '#/$defs/TagValue',
            },
          },
        },
      },
    },
  },
  {
    name: 'update-template',
    title: 'Update template',
    operationId: 'updateTemplate',
    description:
      "Update a template. Partially updates a template. This is a PATCH: only the fields present in the body are changed; omitted fields are left untouched. See `UpdateTemplateRequest` for the full body. Mutable fields: `name`, `image`, `args`, `disk`, `ports`, `env`, `registry`, `mounts`, `serverless`, `public`, and `category`. Only the template's owner can update it (authenticated via the request's API key); public catalog templates are readable via GET but return `404` here. Returns `200` with the full updated template. Pods and endpoints already created from this template are not changed retroactively — the template is a snapshot applied at creation time.",
    method: 'PATCH',
    path: '/v2/templates/{id}',
    params: [
      {
        name: 'id',
        location: 'path',
      },
    ],
    hasBody: true,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
    schemaOnDemand: true,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
        },
        body: {
          $ref: '#/$defs/UpdateTemplateRequest',
          type: 'object',
        },
      },
      required: ['id', 'body'],
      $defs: {
        BaseContainerConfig: {
          type: 'object',
          properties: {
            args: {
              type: 'string',
              description:
                'The container\'s command as one raw string: a bare shell string is treated as CMD and split into arguments; a JSON object `{"entrypoint":[...],"cmd":[...]}` sets either or both. Send `""` to clear; omit to leave unchanged.',
              examples: [
                '--model meta-llama/Llama-3-8B --max-model-len 8192',
                '{"entrypoint":["/bin/bash","-c"],"cmd":["python -u main.py"]}',
                '',
              ],
            },
            cmd: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Container CMD in exec form: when the image defines an ENTRYPOINT, the argument list passed to it. Encoded into `args`; supply both only when they describe the same command. Send `[]` to clear; omit to leave unchanged.',
              examples: [
                ['--model', 'meta-llama/Llama-3-8B', '--max-model-len', '8192'],
              ],
            },
            entrypoint: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                "Container ENTRYPOINT in exec form, overriding the image's own. Encoded into `args` field; supplying both is allowed only when they describe the same command. Send `[]` to clear, omit to leave unchanged.",
              examples: [['/bin/bash', '-c']],
            },
            disk: {
              type: 'integer',
              minimum: 1,
              description:
                'Container disk in GB (ephemeral, wiped on restart). On CPU, bounded by the selected vCPU count times `maxContainerDiskGbPerVcpu` from `list-cpu-types`; a larger value is a 400.',
              examples: [50],
            },
            env: {
              type: 'object',
              additionalProperties: {
                type: 'string',
              },
              description: 'Environment variables as key-value pairs',
              examples: [
                {
                  JUPYTER_PASSWORD: 'changeme',
                },
              ],
            },
            image: {
              type: 'string',
              description: 'Docker image reference',
              examples: ['runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404'],
            },
            ports: {
              type: 'array',
              description: 'Exposed ports, formatted as port/protocol',
              items: {
                type: 'string',
              },
              examples: [['8888/http', '22/tcp']],
            },
          },
        },
        ContainerConfig: {
          allOf: [
            {
              $ref: '#/$defs/BaseContainerConfig',
            },
            {
              type: 'object',
              properties: {
                registry: {
                  type: ['string', 'null'],
                  description:
                    'Container registry credential ID for a private image: one of your credentials from `/v2/registries`. Leave it unset for a private Amazon ECR image.',
                  examples: [null],
                },
              },
            },
          ],
        },
        PersistentMount: {
          type: 'object',
          required: ['size', 'path'],
          additionalProperties: false,
          description:
            "Host-local persistent storage. Pinned to the pod's host machine — data does not survive a host failure. Disallowed on CPU pods. Mutually exclusive with NetworkMount. Deprecated: prefer NetworkMount for any data you cannot recreate.",
          properties: {
            size: {
              type: 'integer',
              minimum: 10,
              description:
                'Host-local persistent storage in GB. Minimum 10 GB.',
              examples: [20],
            },
            path: {
              type: 'string',
              description:
                'Mount path inside the container. May be changed via PATCH.',
              examples: ['/workspace'],
            },
          },
        },
        TemplateCategory: {
          type: 'string',
          description:
            'Controls how the template is grouped and filtered in the Runpod console. It does not affect hardware selection, scheduling, or billing. `CPU` — CPU-only workloads. `NVIDIA` — NVIDIA GPU workloads. `AMD` — AMD GPU workloads',
          enum: ['CPU', 'NVIDIA', 'AMD'],
        },
        TemplateMounts: {
          type: 'object',
          additionalProperties: false,
          description:
            'Storage mounts for containers from this template: a single `persistent` mount only (`network` is rejected). On update, omitting `mounts` or sending `{}` leaves the existing mount unchanged.',
          properties: {
            persistent: {
              $ref: '#/$defs/PersistentMount',
            },
          },
        },
        UpdateTemplateRequest: {
          allOf: [
            {
              $ref: '#/$defs/ContainerConfig',
            },
            {
              type: 'object',
              properties: {
                allowedCudaVersions: {
                  type: 'array',
                  items: {
                    type: 'string',
                    pattern: '^\\d+\\.\\d+$',
                  },
                  description:
                    'Acceptable CUDA versions for pods created from this template. An explicit `[]` clears the constraint; omitting the field leaves it unchanged.',
                },
                category: {
                  $ref: '#/$defs/TemplateCategory',
                },
                mounts: {
                  $ref: '#/$defs/TemplateMounts',
                },
                name: {
                  type: 'string',
                  minLength: 1,
                },
                public: {
                  type: 'boolean',
                },
                serverless: {
                  type: 'boolean',
                },
                startJupyter: {
                  type: 'boolean',
                  description:
                    'Start JupyterLab at container startup (`JUPYTER_PASSWORD` env injection). See the create-time field for details.',
                },
                startSsh: {
                  type: 'boolean',
                  description:
                    'Provision SSH access at container startup (`PUBLIC_KEY` env injection). See the create-time field for details.',
                },
              },
            },
          ],
          unevaluatedProperties: false,
        },
      },
    },
  },
];
