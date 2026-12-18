// Curated log tools. Pod logs (GET /v2/pods/{id}/logs) and worker logs
// (GET /v2/serverless/{id}/workers/{workerId}/logs) are the same feature on
// two resources: an SSE stream of `data: {source,line,ts}` frames that stays
// open to tail live output. The generated JSON dispatch cannot consume
// text/event-stream, so both operations are excluded in generator-config.yaml
// and served here as bounded snapshots instead.

import { sdkBase } from '../../_shared/hosts.js';
import type { CuratedTool } from '../types.js';
import { collectLogSnapshot, type LogSnapshotParams } from '../clients/sse.js';
import { ok, runTool } from './util.js';
import { readOnly } from './annotations.js';

const logStreamProperties = {
  source: {
    type: 'string',
    enum: ['container', 'system', 'both'],
    description: 'Which log source to read (default: both)',
  },
  tail: {
    type: 'integer',
    minimum: 0,
    maximum: 5000,
    description:
      'Historical lines to backfill before live output (API default 100, max 5000; 0 = live only). Ignored when `since` is set.',
  },
  since: {
    type: 'string',
    description:
      'RFC3339 timestamp to resume after (exclusive). Replays container lines only; system lines stream live from the call. When set, `tail` is ignored.',
  },
  maxWaitMs: {
    type: 'integer',
    minimum: 500,
    maximum: 30000,
    description:
      'How long to read the stream once it opens, in ms (default 5000, max 30000)',
  },
} as const;

function baseUrl(): string {
  return sdkBase(process.env);
}

// The low-level MCP server never validates inputSchema, so the schema bounds
// above are advisory. Re-derive the params here — otherwise a hostile
// maxWaitMs holds the SSE socket open arbitrarily and a non-numeric tail goes
// to the wire as ?tail=garbage.
function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number | undefined
): number | undefined {
  const n = typeof value === 'number' ? value : Number(value);
  if (value === undefined || value === null || !Number.isFinite(n)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

const LOG_SOURCES = logStreamProperties.source.enum;

function logParams(args: Record<string, unknown>): LogSnapshotParams {
  return {
    source: LOG_SOURCES.includes(args.source as (typeof LOG_SOURCES)[number])
      ? (args.source as LogSnapshotParams['source'])
      : undefined,
    tail: clampInt(args.tail, 0, 5000, undefined),
    since: typeof args.since === 'string' ? args.since : undefined,
    maxWaitMs: clampInt(args.maxWaitMs, 500, 30_000, undefined),
  };
}

export const streamPodLogs: CuratedTool = {
  name: 'stream-pod-logs',
  title: 'Stream Pod logs',
  holdsResponse: true,
  annotations: readOnly,
  description:
    "Read a bounded snapshot of a Pod's logs (container and/or system source). Holds the live stream open for maxWaitMs and returns the parsed log lines; `truncated: true` means the size cap cut the output. For later container lines, call again with `since` set to the last container line's `ts`; `since` does not replay system lines, so for those request a smaller `tail`.",
  inputSchema: {
    type: 'object',
    properties: {
      podId: { type: 'string', description: 'ID of the Pod to read logs from' },
      ...logStreamProperties,
    },
    required: ['podId'],
  },
  handler: (ctx, args) =>
    runTool(async () =>
      ok(
        await collectLogSnapshot(
          ctx.sse,
          `${baseUrl()}/v2/pods/${encodeURIComponent(args.podId as string)}/logs`,
          logParams(args)
        )
      )
    ),
};

export const streamWorkerLogs: CuratedTool = {
  name: 'stream-worker-logs',
  title: 'Stream worker logs',
  directoryDescription:
    "Read a bounded snapshot of a Serverless worker's logs (container, system, or both). Holds the live stream open for maxWaitMs and returns the parsed log lines; truncated: true means the size cap cut the output. A worker whose container keeps failing to start can report RUNNING or THROTTLED while its logs show the failure.",
  holdsResponse: true,
  annotations: readOnly,
  description:
    "Read a bounded snapshot of a Serverless worker's logs (container and/or system source). Holds the live stream open for maxWaitMs and returns the parsed log lines; `truncated: true` means the size cap cut the output. For later container lines, call again with `since` set to the last container line's `ts`; `since` does not replay system lines, so for those request a smaller `tail`. Get worker IDs from list-endpoint-workers. Use this whenever a job stays IN_QUEUE while workers exist, whatever status they report — a crash-looping container often still shows RUNNING or THROTTLED with unhealthy 0, so these logs, not the worker status, are what identify a crash loop.",
  inputSchema: {
    type: 'object',
    properties: {
      endpointId: {
        type: 'string',
        description: 'ID of the Serverless endpoint the worker belongs to',
      },
      workerId: {
        type: 'string',
        description: 'ID of the worker to read logs from',
      },
      ...logStreamProperties,
    },
    required: ['endpointId', 'workerId'],
  },
  handler: (ctx, args) =>
    runTool(async () =>
      ok(
        await collectLogSnapshot(
          ctx.sse,
          `${baseUrl()}/v2/serverless/${encodeURIComponent(args.endpointId as string)}/workers/${encodeURIComponent(args.workerId as string)}/logs`,
          logParams(args)
        )
      )
    ),
};

export const logTools: CuratedTool[] = [streamPodLogs, streamWorkerLogs];
