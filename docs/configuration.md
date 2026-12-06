# Configuration

Environment variables and behavior notes for the Runpod MCP server. See the [README](../README.md) for install and connection instructions.

## API hosts

The server is v2-only (the v1 REST API and `RUNPOD_REST_VERSION` are retired). All hosts are env-overridable, read per process:

| Variable | Default | Used for |
| --- | --- | --- |
| `RUNPOD_API_BASE_URL` | `https://api.runpod.io` | REST v2 management API (the generated tools) |
| `RUNPOD_SERVERLESS_API_URL` | `https://api.runpod.ai/v2` | Serverless runtime plane (run/status/stream jobs) |
| `RUNPOD_PUBLIC_GRAPHQL_URL` | `https://api.runpod.io/graphql` | Credential-free discovery (capacity, Hub, public endpoints) |
| `RUNPOD_AUTHED_GRAPHQL_URL` | `https://api.runpod.io/graphql` | GraphQL writes that carry the caller's key — point only at a trusted host |
| `RUNPOD_MCP_URL` | `https://mcp.runpod.io/` | Hosted server that stdio `search-docs` calls with the caller's key — point only at a trusted host |

ALP (Agent Learning Protocol) tools — `report_feedback` / `save_to_journal` / `ask_question` / `read_journal` — are **hosted-only**: they appear only when the deployment configures its storage sink (`ALP_SINK_URL` + `ALP_SINK_SECRET`), and never on local stdio. The server never asks an agent to use them unprompted, and nothing is added to a tool result on their behalf. See `docs/agent-learning-protocol.md`.

`search-docs` searches the Runpod docs, curated support knowledge, blog and site through the runpod-assistant knowledge index. The hosted server lists it when it holds the index's service key (`KNOWLEDGE_SEARCH_URL` + `RUNPOD_ASSISTANT_API_KEY`) and searches in-process. Local stdio calls the hosted `POST /api/search` with your own API key, so the npm package never holds the service key. Capacity rejections from the index (503, 429) are retried server-side with jittered backoff.

To develop against a non-production API, pair the runtime override with the matching spec: pull it in runpod/js-sdk (`SPEC_URL=... pnpm spec:pull`), then run `RUNPOD_SPEC_PATH=<that file> pnpm generate` here (see `specgen/README.md`).

## Bounded tool surface

A client hands the model a fixed number of tools and drops the rest without saying which. VS Code is the strict one: one model gets 128 tools for the whole session, its own built-in tools and every connected server included. This server serves about 140, so a VS Code session lost a third of it in an order nobody chose — the tail of the list, not the tools the task needed. `RUNPOD_MCP_TOOL_BUDGET` bounds `tools/list` instead, and the server applies a bound by itself for the one client whose cap is known.

| Setting | Listed |
| --- | --- |
| unset, default client | every tool |
| unset, client name is VS Code or Copilot | 48: the 46 tools a Runpod task needs first, plus the two bridge tools |
| `RUNPOD_MCP_TOOL_BUDGET=32` | 32, the same way, for any client |
| `RUNPOD_MCP_TOOL_BUDGET=off` | every tool, whatever the client |

A bound keeps the tools a task reaches for first, in this order: the guides that route a task (`list-guides`, `read-guide`), `describe-tool`, the compute catalog and live capacity, Pods, endpoints, jobs and workers, templates, the Hub, network volumes, then balance, billing and account, then `lookup-concept`. The order is `CORE_TOOL_NAMES` in `src/specgen/tool-budget.ts`; a name the served profile does not have is skipped. Everything after it leaves `tools/list` and is served by two bridge tools instead:

- `find-tools` searches the whole surface by name, title and description words.
- `describe-tool` returns a match's full argument schema, as it does for any tool.
- `call-tool` runs a tool by name with those arguments.

Nothing becomes unreachable: an unlisted tool still answers `tools/call` by name, and `describe-tool` still serves its schema, so a bound changes what the handshake carries, never what the server can do. A call through `call-tool` is validated against the named tool's own schema and its result is returned unchanged. The initialize briefing says the same, so an agent knows an operation missing from its list is not missing from the server.

The directory profile (`/directory`) is never bounded: it lists every tool with its full schema, which is what directories require, and it never serves the bridge tools. A value that is not a count is logged as `tool_budget_invalid` and leaves the surface unbounded, because a typo must not hide tools. Set the variable in the `env` of the server's entry in your MCP client's configuration; the README shows the entry for a local install.

## Hiding a concept rule

`lookup-concept` and `search-concepts` serve the concept rules of the `@runpod/plugin-knowledge` version that `package.json` pins exactly. Each release checks that this version was published with npm provenance built in `runpod/runpod-plugins-official` (`pnpm knowledge:provenance`). A rule is withdrawn by deleting it in a patch release of that package, which reaches users with the next `@runpod/mcp-server` release. Until then the hosted server can hide it: set `KNOWLEDGE_HIDDEN_RULES` to the rule ids, comma-separated, as the `id` field of `search-concepts` shows them. The server reads the variable once at startup and leaves those rules out of `search-concepts` and `lookup-concept`, including every place a rule id is cited: a rule's `see`, a step's `rules`, a doc's `rules` and `linked_rules`. An id the pinned bundle does not hold is logged at startup as `knowledge_hidden_rule_unknown`: a typo, or a rule that a later release already deleted. Set it on the hosted server only; local installs get the withdrawal from the release. A disputed rule is not hidden: it is served with `conflict: true`.

## Result format

Tool results are compact JSON: no indentation or line breaks, which saved about 13 to 19% of the tokens of the two results measured with Claude Haiku 5.5 (both under their size cap). A full list page holds more rows instead, since a page is capped in bytes as sent (`docs/pagination.md`). Set `MCP_PRETTY_RESPONSES=true` to send them indented by two spaces instead, for people reading raw tool output; any other value, or none, means compact. The page budget always measures the format that is sent. Text results such as READMEs are sent as written either way. To read a compact result yourself, pipe it through `jq .`. It is a server environment variable: for a local install, set it in the `env` of the server's entry in your MCP client's config. The hosted server sends compact JSON.

## Argument validation

Every tool call is checked against the tool's full input schema, the same schema `tools/list` advertises (or, for a tool that lists only its call shape, the one `describe-tool` returns). That covers types, enums, ranges and nested fields, not just the top-level required and unknown arguments the server always rejects. `MCP_SCHEMA_VALIDATION` decides what happens to a call that fails the check. It defaults to `shadow`: the call goes out unchanged, and the server logs a `schema_violation` line carrying the tool name and, for each failure, the schema keyword and schema location, never argument values. `enforce` rejects the call before any request is built, with an `invalid_arguments` error that lists each field's path, the problem, and the allowed values for an enum. `off` skips the check.

Shadow is the default because the vendored OpenAPI spec can be stricter than the live API, and a call the API accepts must not be blocked by this server. Read the `schema_violation` lines before switching to `enforce`. A violation on a call that succeeded upstream points at a spec mismatch, to fix in the spec patch layer in runpod/js-sdk (`packages/typescript-api-sdk/scripts/fix_spec.py`). The fix reaches this server when it moves to the SDK release that contains it and regenerates the tools. A `null` sent for an optional argument, at any depth, counts as omitted, as do the empty optional query parameters the server already drops. Formats are not checked here; the API checks them. The ALP write tools, which never return an error by design, are not checked.

## Serverless endpoint types and autoscaling

`create-endpoint` takes a `body` object matching the REST v2 schema. Set
`body.type` explicitly to `QUEUE` or `LOAD_BALANCER`; it has no default. The
endpoint type cannot be changed after creation.

Set `body.scaling` to `{ "type": "QUEUE_DELAY", "queueDelay": 4 }` for a queue
delay target, or `{ "type": "REQUEST_COUNT", "requestCount": 1 }` for a request
count target. Load-balancing endpoints support request-count scaling only.
Configure worker bounds and idle time under `body.workers` (`min`, `max`,
`idleTimeout`). Idle timeout is rejected for queue endpoints using request-count
scaling. Consult the current tool schema for required fields and numeric limits.

Read `requestUrls` from `get-endpoint` for the runtime URLs; `list-endpoints`
omits those derived URLs. To use a non-production management API, set
`RUNPOD_API_BASE_URL` to its base URL **without `/v2`**. The generated paths
already include that prefix. The legacy `RUNPOD_REST_V2_API_URL` spelling does
not configure the SDK.

## Private image pull: credentials vs ECR delegation

Two ways to let Runpod pull a private image, and they are not interchangeable:

- **`create-registry`** — stores a username + password/token. Works for any registry (Docker Hub, GHCR, Quay, self-hosted). Reference the resulting id from `create-pod` / `create-endpoint` via `body.registry`.
- **`create-delegation`** — **AWS ECR only, no credentials stored.** You register an ECR repository ARN and Runpod is granted scoped pull access; the reply carries a `dockerRegistryUri`. Manage with `list-delegations`, revoke with `revoke-delegation`.

Prefer the delegation for ECR — nothing long-lived is stored on Runpod's side.

## Large tool output

Every list tool returns one page per call: up to 20 rows by default (up to 100 for the small catalogs `list-gpu-types`, `list-cpu-types`, `list-data-centers` and `get-capacity`, so usually all of them, and for the endpoint-metrics reads) and up to 100 with `limit`, and a page also stops before 24,000 bytes, so it stays within what common MCP clients pass to the model from one tool result. Follow `pagination.nextCursor` while `pagination.hasNextPage` is true. `docs/pagination.md` explains the contract, including `total`, `listChanged` and the cursor. Lists are bounded, except that a single row larger than the budget comes back alone; other results are not. A single `get-*` object is returned whole, and **Serverless job output** — `run-endpoint`, `runsync-endpoint`, `get-job-status`, and especially `stream-job` — is returned as-is and is **not** size-capped. A very large or long-streaming result can exceed the context window. If output may be huge, have the agent write it to a file, or set `s3Config` on the job so large outputs go to object storage.
