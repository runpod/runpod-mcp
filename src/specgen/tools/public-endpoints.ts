// Curated list-public-endpoints tool. Runpod Public Endpoints (managed
// pay-per-use model APIs) have no REST home — the catalog is the public
// GraphQL query allAiApiPublicConfigs, served unauthenticated. Ported from
// the official MCP server (Apache-2.0, runpod/runpod-mcp).

import type { ToolContext } from '../context.js';
import type { ToolResult } from '../dispatch.js';
import type { CuratedTool } from '../types.js';
import {
  cursorError,
  listPaginationProperties,
  pageInMemory,
} from '../pagination.js';
import { ok, runTool } from './util.js';
import { readOnly } from './annotations.js';

interface PublicEndpointConfig {
  id: string;
  aiApiId: string;
  modelName: string;
  displayName: string;
  description: string | null;
  metadata: string | null;
  isLive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PublicEndpointsResponse {
  allAiApiPublicConfigs: PublicEndpointConfig[];
}

// `metadata` is a JSON string carrying pricing and classification. Parsed
// defensively — a malformed value falls back to undefined fields.
interface PublicEndpointMetadata {
  cost?: number;
  owner?: string;
  source?: string;
  tag?: string;
  priceString?: string;
}

function parseMetadata(
  metadata: string | null | undefined
): PublicEndpointMetadata {
  if (!metadata) return {};
  try {
    const parsed = JSON.parse(metadata) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as PublicEndpointMetadata)
      : {};
  } catch {
    return {};
  }
}

const CATALOG_QUERY = `
        query {
          allAiApiPublicConfigs {
            id
            aiApiId
            modelName
            displayName
            description
            metadata
            isLive
            createdAt
            updatedAt
          }
        }
      `;

interface CatalogEntry {
  config: PublicEndpointConfig;
  meta: PublicEndpointMetadata;
}

async function fetchCatalog(ctx: ToolContext): Promise<CatalogEntry[]> {
  const data = await ctx.graphql.public<PublicEndpointsResponse>(CATALOG_QUERY);
  return data.allAiApiPublicConfigs.map((c) => ({
    config: c,
    meta: parseMetadata(c.metadata),
  }));
}

// The directory profile (src/specgen/profile.ts) serves text models only.
// App directories do not list connectors that generate images, video or audio
// with a hosted model, so there the catalog leaves those models out and a job
// submitted to one is refused. A model counts as text only when the catalog
// says so: an entry with a new or missing modality is treated as not text.
const TEXT_MODALITY = 'language';

// `metadata` is JSON from the catalog, so `source` can be any type.
function isTextModel(meta: PublicEndpointMetadata): boolean {
  const source: unknown = meta.source;
  return typeof source === 'string' && source.toLowerCase() === TEXT_MODALITY;
}

const NON_TEXT_CACHE_TTL_MS = 5 * 60_000;
// How long one job call waits for a catalog refresh. The hosted server answers
// inside a 60-second gateway deadline and a job tool can hold up to 45 of it,
// so the check is kept well inside the rest. A refresh that takes longer keeps
// running for the next caller; this one decides on the copy it has.
const CATALOG_WAIT_DEFAULT_MS = 8_000;
let catalogWaitMs = CATALOG_WAIT_DEFAULT_MS;
let nonTextCache: { ids: Set<string>; fetchedAt: number } | undefined;
let nonTextRefresh: Promise<void> | undefined;

/** Test seam: forget the cached catalog and any refresh under way, and set
 *  how long a call waits for a refresh. */
export function resetPublicEndpointCache(
  waitMs = CATALOG_WAIT_DEFAULT_MS
): void {
  nonTextCache = undefined;
  nonTextRefresh = undefined;
  catalogWaitMs = waitMs;
}

// Ids of every Public Endpoint that is not a text model, live or not, and
// whether that copy is current. The catalog is public and the same for every
// caller, so one copy is shared and refreshed every few minutes. Callers that
// arrive while a refresh is under way wait for that one request. When a
// refresh fails the last copy is kept, marked stale: what it lists is still
// refused, but it no longer says anything about an id it does not list.
async function nonTextEndpointIds(
  ctx: ToolContext
): Promise<{ ids: Set<string> | undefined; fresh: boolean }> {
  const isFresh = () =>
    nonTextCache !== undefined &&
    Date.now() - nonTextCache.fetchedAt < NON_TEXT_CACHE_TTL_MS;
  if (isFresh()) return { ids: nonTextCache?.ids, fresh: true };
  nonTextRefresh ??= fetchCatalog(ctx)
    .then((catalog) => {
      nonTextCache = {
        ids: new Set(
          catalog
            .filter(({ meta }) => !isTextModel(meta))
            .map(({ config }) => config.aiApiId.toLowerCase())
        ),
        fetchedAt: Date.now(),
      };
    })
    .catch(() => {
      // Keep the stale copy, if there is one.
    })
    .finally(() => {
      nonTextRefresh = undefined;
    });
  await withinCatalogWait(nonTextRefresh);
  return { ids: nonTextCache?.ids, fresh: isFresh() };
}

/** Resolves when `work` does or when the catalog wait runs out, whichever
 *  comes first. True when `work` finished in time. */
async function withinCatalogWait(work: Promise<unknown>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finished = await Promise.race([
    work.then(() => true),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), catalogWaitMs);
    }),
  ]);
  clearTimeout(timer);
  return finished;
}

// Whether `endpointId` is one of the caller's own Serverless endpoints. The
// account lookup answers 404 for a hosted model's id, so a hit proves the job
// is on the caller's own compute. Any failure counts as not proven.
async function isOwnEndpoint(
  ctx: ToolContext,
  endpointId: string
): Promise<boolean> {
  let own = false;
  await withinCatalogWait(
    ctx.sdk
      .GET('/v2/serverless/{id}', { params: { path: { id: endpointId } } })
      .then(({ response }) => {
        own = response.ok;
      })
      .catch(() => {
        // Not proven.
      })
  );
  return own;
}

export const NON_TEXT_PUBLIC_ENDPOINT_ERROR =
  "This server doesn't run Runpod's hosted image, video or audio models. It runs hosted text models and your own Serverless endpoints.";

export const NON_TEXT_PUBLIC_ENDPOINT_HINT =
  'Use a hosted text model, or one of your own Serverless endpoints.';

/** The directory profile's gate on job submission and retry: a refusal when
 *  `endpointId` names a hosted image, video or audio model, otherwise null.
 *
 *  With a current catalog, an id it does not list as non-text may run. Without
 *  one (the refresh failed or is slow), the last copy still refuses what it
 *  lists, and any other id runs only when the account lookup proves it is the
 *  caller's own endpoint: a model added or reclassified since the last copy
 *  must not slip through. Every refusal happens before any job request to
 *  Runpod, so it carries `beforeEffect`. */
export async function refuseNonTextPublicEndpoint(
  ctx: ToolContext,
  endpointId: unknown
): Promise<ToolResult | null> {
  if (typeof endpointId !== 'string' || !endpointId) return null;
  const { ids, fresh } = await nonTextEndpointIds(ctx);
  if (ids?.has(endpointId.toLowerCase()))
    return {
      ok: false,
      status: 403,
      beforeEffect: true,
      payload: {
        error: NON_TEXT_PUBLIC_ENDPOINT_ERROR,
        hint: NON_TEXT_PUBLIC_ENDPOINT_HINT,
      },
    };
  if (fresh || (await isOwnEndpoint(ctx, endpointId))) return null;
  return {
    ok: false,
    status: 503,
    beforeEffect: true,
    payload: {
      error:
        "Couldn't check this endpoint against the Public Endpoint catalog, and it isn't one of your own Serverless endpoints. Nothing was sent to Runpod.",
      hint: 'Retry the same call in a moment.',
    },
  };
}

function createListPublicEndpoints(textOnly: boolean): CuratedTool {
  return {
    name: 'list-public-endpoints',
    title: 'List public endpoints',
    directoryDescription:
      'List Runpod Public Endpoints for text models: managed, pay-per-use model APIs that need no deployment. Public catalog; no sign-in needed. Each result includes its endpointId, model name, owner and pricing. Only live endpoints are listed unless includeOffline is true.',
    annotations: readOnly,
    description:
      'List Runpod Public Endpoints — managed, pay-per-use model APIs (text, image, video, audio) that require no deployment. Public catalog, no auth required. Each result includes the endpointId to call with run-endpoint/runsync-endpoint (or via https://api.runpod.ai/v2/{endpointId}), the model name, modality, owner, and pricing. Only live endpoints are returned by default; set includeOffline:true to also list ones that are not currently live.',
    inputSchema: {
      type: 'object',
      properties: {
        ...listPaginationProperties(),
        searchTerm: {
          type: 'string',
          description: textOnly
            ? "Case-insensitive search across display name, model name, endpoint id, description, owner, and tag (e.g. 'kimi', 'qwen')"
            : "Case-insensitive search across display name, model name, endpoint id, description, owner, and tag (e.g. 'kimi', 'video', 'flux')",
        },
        modality: {
          type: 'string',
          description:
            "Filter by modality/category (the metadata source field, e.g. 'language', 'image', 'video', 'audio')",
        },
        owner: {
          type: 'string',
          description:
            "Filter by model owner (e.g. 'moonshot', 'minimax', 'google')",
        },
        includeOffline: {
          type: 'boolean',
          description:
            'Include endpoints that are not currently live (isLive:false). Default false — only live endpoints are listed.',
        },
      },
    },
    // A bad cursor is rejected before the catalog is fetched.
    handler: async (ctx, args) =>
      cursorError('list-public-endpoints', args) ??
      runTool(async () => {
        let configs = await fetchCatalog(ctx);

        if (textOnly) {
          configs = configs.filter(({ meta }) => isTextModel(meta));
        }
        if (!args.includeOffline) {
          configs = configs.filter(({ config }) => config.isLive);
        }
        if (args.modality) {
          const term = String(args.modality).toLowerCase();
          configs = configs.filter(
            ({ meta }) => (meta.source ?? '').toLowerCase() === term
          );
        }
        if (args.owner) {
          const term = String(args.owner).toLowerCase();
          configs = configs.filter(
            ({ meta }) => (meta.owner ?? '').toLowerCase() === term
          );
        }
        if (args.searchTerm) {
          const term = String(args.searchTerm).toLowerCase();
          configs = configs.filter(({ config, meta }) =>
            [
              config.displayName,
              config.modelName,
              config.aiApiId,
              config.description,
              meta.owner,
              meta.tag,
              meta.source,
            ].some((field) => (field ?? '').toLowerCase().includes(term))
          );
        }

        // Stable, scannable order for the catalog; the id breaks ties so
        // equal names keep one order across calls and the cursor holds.
        configs = [...configs].sort(
          (a, b) =>
            a.config.displayName.localeCompare(b.config.displayName) ||
            a.config.aiApiId.localeCompare(b.config.aiApiId)
        );

        const result = configs.map(({ config, meta }) => ({
          endpointId: config.aiApiId,
          displayName: config.displayName,
          modelName: config.modelName,
          description: config.description,
          modality: meta.source,
          tag: meta.tag,
          owner: meta.owner,
          pricing: meta.priceString,
          isLive: config.isLive,
          baseUrl: `https://api.runpod.ai/v2/${config.aiApiId}`,
          createdAt: config.createdAt,
          updatedAt: config.updatedAt,
        }));

        const listed = pageInMemory(
          'list-public-endpoints',
          result,
          args,
          (endpoints, pagination) => ({ endpoints, pagination })
        );
        return listed.ok ? ok(listed.payload) : listed;
      }),
  };
}

export const listPublicEndpoints = createListPublicEndpoints(false);

/** The directory profile's catalog: text models only. The profile also hides
 *  the modality filter (DIRECTORY_TOOLS omitInputs). */
export const listPublicEndpointsTextOnly = createListPublicEndpoints(true);
