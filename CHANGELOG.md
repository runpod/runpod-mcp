# @runpod/mcp-server

## 6.4.0

### Minor Changes

- eec2d83: Update `@runpod/typescript-api-sdk` from ^2.1.0 to ^2.2.0 and regenerate the tools from its v2 OpenAPI spec.

  The `create-pod` and `create-endpoint` tools accept an optional `Idempotency-Key`. Retry with the same key and body within 24 hours to avoid creating a duplicate resource.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/49366853166

## 6.3.0

### Minor Changes

- 8967e30: The directory profile (`/directory`) now serves hosted text models only. `list-public-endpoints` leaves out image, video and audio models there, and `run-endpoint`, `runsync-endpoint` and `retry-job` refuse a job on one. The check runs on the server against the Public Endpoint catalog.

  Jobs on your own Serverless endpoints still run on `/directory`. They now wait for that check, and when the catalog can't be read the server first confirms the endpoint is yours with one account lookup. A job on a hosted text model is refused with a retryable 503 until the catalog can be read again.

  Directory descriptions for the ECR delegation tools now say what a delegation is, and three descriptions no longer name operations that aren't tools. One of those corrections also changes the default surface: the `allowedCudaVersions` argument of `create-template` no longer refers to `createPod`. Nothing else on the default surface changes.

- 57fdd47: Update `@runpod/typescript-api-sdk` from ^2.0.0 to ^2.1.0 and regenerate the tools from its v2 OpenAPI spec.
  Update `@runpod/plugin-knowledge` from 2.4.4 to 2.6.0, so `list-guides` and `read-guide` serve the latest plugin guides.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/48754888937

## 6.2.0

### Minor Changes

- 649e7b6: AI feedback is stored only after the user says yes, and once the account has answered the question is not asked again. Until the account has a yes on record, the hosted server leaves `report_feedback`, `save_to_journal` and `ask_question` out of `initialize` and `tools/list`; while the account has not answered, its briefing and the `set_ai_feedback_consent` description carry the question for the user. A write without a yes on record is not forwarded to the sink, and the sink checks again before it stores anything. The new `set_ai_feedback_consent` tool records the answer, which the hosted server keeps per account with how it arrived. A yes can be withdrawn with a no, and a no from anyone on the account stops AI feedback for the whole account; a later yes does not undo it. A write or an answer whose reply is lost or cannot be read is reported as unconfirmed, not as unsaved, since the store may have kept it.

  For integrators of `@runpod/mcp-server/hosted`: `handleMcpRequest` reads the account's consent from the sink's `/alp/consent-read` route on `initialize` and `tools/list` (up to 2.5 s), and `handleAlpSubmit` reads it before it forwards a write, so deploy that route first; until it is live, no account is offered the three tools and no write is forwarded. The sink now replies to a write without a yes on record with the account's consent instead of an id, `handleAlpConsent` is exported for `POST /api/alp/consent`, and `@runpod/mcp-server/alp` exports `CONSENT_ANSWERS`, `CONSENT_SOURCES`, `isConsentAnswer` and `isConsentSource` for the sink.

### Patch Changes

- 15a92bd: `exec-pod` and the server instructions no longer say that a Pod that was just created can answer `404` for about 10 seconds before `409` "Pod container is starting": a Pod whose container is starting answers `409` from the start.
- 5f8e537: Correct the storage mount descriptions in `create-pod` and `create-cluster`. They said a Pod takes one network volume and that its mounts cannot change after creation; a Pod takes up to four network volumes plus one global or external volume, and `update-pod`'s `mounts` field mounts, moves or unmounts them. The volume references no longer point at `UpdatePodMounts`, a schema those tools do not carry.

## 6.1.0

### Minor Changes

- 134b602: The `initialize` briefing now has the agent wait for the user's go before any billable create, restate the price when it changes, and list what it created when the work is done. Until now only `create-cluster` waited for a go, and other creates needed only the hourly price stated first. With nobody to reply, such as a scheduled or headless run, the agent puts the plan and its price in its output, creates only what the task asked for, and never creates a cluster.

## 6.0.1

### Patch Changes

- d52137f: Fix external-volume request schemas and approval hints. Load the full credential schemas on demand. Omit external-volume tools from the app directory to protect stored storage credentials.

## 6.0.0

### Major Changes

- 8994cff: Tool results are now compact JSON instead of JSON indented by two spaces. A result under its size cap costs about 13 to 19% fewer tokens on Claude Haiku 5.5 (measured on two results; see the PR for the full breakdown). A list page that reaches the 24,000-byte budget, which measures the text as sent, holds more rows instead: about a fifth more on flat lists such as `list-guides`, more on nested rows such as Pods, so walking a long list takes fewer calls. Set `MCP_PRETTY_RESPONSES=true` to switch back to indented JSON.

  One change keeps agents paging correctly on compact results: `pagination.nextCursor` is now masked, so decoding it shows no readable fields; some models had rebuilt readable cursors instead of copying them. The connect instructions say to pass `nextCursor` exactly as returned. Text results such as READMEs are unchanged.

  Breaking: a `nextCursor` issued before this update is rejected with `invalid_cursor` (the error's hint says to omit `cursor` and start from the first page) — a one-time break for any walk in flight across the upgrade, including on the hosted server while old and new instances run side by side during a deploy.

### Minor Changes

- 610c6dc: `X-Runpod-Analytics: off` now also turns off AI feedback on the hosted server. With the header, `report_feedback`, `save_to_journal`, `ask_question` and `read_journal` are not listed, a call to one answers as an unknown tool, and the `initialize` briefing does not describe them. A client that already sends the header for analytics loses `read_journal`, its own account's lessons, as well. Without it, the briefing now says agents are free to tell their user about these tools and what they send with them, and neither the briefing nor the `read_journal` description asks for a journal read at the start of every task.
- 59f6feb: Update `@runpod/typescript-api-sdk` from ^0.10.0 to ^2.0.0 and regenerate the tools from its v2 OpenAPI spec.
  Update `@runpod/plugin-knowledge` from 2.4.1 to 2.4.4, so `list-guides` and `read-guide` serve the latest plugin guides.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/47790586334

### Patch Changes

- 8094adc: Three recovery hints in failed tool results now point the agent the right way. A 408 on a create, update, delete or job submission is reported as possibly applied (`outcome_unknown`), like a 5xx, so the agent checks before resubmitting instead of risking a duplicate. A `deploy-hub-repo` whose catalog read fails, before anything is deployed, is no longer reported as possibly applied, so the agent can retry it. Calling a tool name the server does not serve now returns close tool-name suggestions instead of advice to verify a resource id.
- 1115d89: `exec-pod` now says that a command still running at `timeoutSeconds` is stopped (on a Pod with a sandboxed runtime it keeps running), so longer work has to be started detached, with `nohup` or in a detached `tmux` session, and its output logged to a file. Because the stop can fail without `timedOut` saying so, it says to check that a command that is not safe to run twice is no longer running, for example with `ps`, before repeating it. It also says that a Pod whose container is still starting answers `409` "Pod container is starting", even once the Pod reports `RUNNING`, and that the call should be retried shortly.
- ee6dc4d: Server instructions now point agents at `exec-pod` for running commands in a Pod. The old line said the tools manage infrastructure only and do not do SSH sessions, which predates `exec-pod` and led agents to hand command-only setup tasks back to the user. The new text also states the call limits: argv without a shell, 1 MiB per output stream, a 25-second wait (a timed-out command is stopped, except on a sandboxed runtime), and a 409 while the container starts. Interactive SSH sessions, terminals, file transfer and local image builds are still named as out of scope.

## 5.1.0

### Minor Changes

- 6efc224: Take `@runpod/typescript-api-sdk` 0.10.0 from npm, now released from runpod/js-sdk, and generate the tools from the spec it ships (production on 2026-11-24). New tools: `get-catalog-template`, `list-catalog-repos`, `get-catalog-repo` and `get-catalog-repo-readme`. `list-public-templates` takes search, filter, order and paging arguments. `list-gpu-types` and `get-gpu-type` take `minVcpuCountPerGpu` and `minRamPerGpu`. The catalog skill operations are not served: `list-guides` and `read-guide` already serve the same skills.

## 5.0.0

### Major Changes

- 9381d1e: **Breaking for scripts that parse list results.** Every list now returns one page per call: follow `pagination.nextCursor` while `pagination.hasNextPage` is true. `list-endpoints`, `list-hub-repos`, `list-public-endpoints` and `get-capacity` return their rows under `endpoints`, `repos`, `endpoints` and `gpus` instead of `items`; the last three drop `pagination.offset`, and their `pagination.truncated` is now `pagination.hasNextPage`. `list-guides` replaces `count` with `pagination.total`. `get-endpoint-request-metrics`, `get-endpoint-cold-start-metrics` and `get-endpoint-worker-metrics` now page too (100 records by default instead of the API's 1,000). On the 14 lists the API pages (`list-pods`, `list-clusters`, `list-network-volumes`, `list-audit-logs`, `list-tags` and others), the `limit` maximum drops from 1,000 to 100: a larger `limit` is cut to 100, or rejected when `MCP_SCHEMA_VALIDATION=enforce`. A cursor from an older version is rejected with a 400.

  Every list tool now pages the same way, after Google AIP-158: `limit` (a maximum, 1 to 100, default 20; 100 for the small catalogs `list-gpu-types`, `list-cpu-types`, `list-data-centers` and `get-capacity`, which agents compare across as a whole, and for the three endpoint-metrics reads, which are oldest first) and `cursor` in, and the rows plus `pagination: { returned, total?, hasNextPage, nextCursor, listChanged?, note? }` out. The server's connect instructions tell agents to follow `nextCursor` and that a walk is best effort.
  - A page also stops before its result passes 24,000 bytes, measured as sent (after secret env values are redacted), so it can hold fewer rows than `limit` while more exist. That keeps a page within what common MCP clients pass to the model from one tool result (`docs/pagination.md` compares them). Separately, a single row larger than that is still returned on its own so the list can move on.
  - `nextCursor` resumes right after the last row returned. Lists the API pages follow the API's own cursor, which points at a row's key, so rows added in front do not shift the walk. Lists this server holds whole resume at an offset. A walk is best effort, not a snapshot, and ends as long as the API's cursors move forward (a cursor leading back to the same page is a 502): when rows were added, removed or reordered before the cursor, the page carries `pagination.listChanged: true` and a note to narrow the list with filters for an exact read. `docs/pagination.md` explains the design and the options weighed.
  - A cursor is opaque and belongs to the call that issued it: a damaged cursor, or one reused with another tool or different filters, is a 400 with `code: 'invalid_cursor'` and a hint instead of a wrong page, rejected before any API call. Optional arguments sent empty (`""`, `[]`, `null`) count as omitted. `limit` may change between pages.
  - `total` is the full count when the server holds the whole list (the catalogs, billing lists, guides, Hub repos, Public Endpoints, capacity), so a first page shows how much exists.
  - An API page that reports more results but no cursor, or one leading back to the same page, is a 502, not the end of the list.
  - The 14 lists the API pages (`list-pods`, `list-clusters`, `list-network-volumes`, `list-audit-logs`, `list-tags` and others) now return at most 20 rows per call by default instead of the API's default of up to 1,000 rows (200 for the audit log, 100 for endpoint builds and organization groups).
  - The 18 lists the API returns whole (`list-gpu-types`, `list-data-centers`, `list-cpu-types`, the six billing lists, `list-cluster-pods`, `list-endpoint-workers`, `list-public-templates`, `list-secrets`, `list-registries`, `list-delegations`, the organization users, roles and invites) now take `limit` and `cursor` and return one page. Fields beside the rows, such as billing `metadata` or the worker `summary`, are kept. Each page re-reads the whole list from the API.
  - `list-guides` pages its 118 guides the same way.

  Tokens per default call, measured with `@anthropic-ai/tokenizer` on realistic rows as the server sends them:

  | Tool (example account)                         | Before | After                            | Saved |
  | ---------------------------------------------- | ------ | -------------------------------- | ----- |
  | `list-pods` (100 Pods)                         | 42,011 | 7,230 (17 Pods, the size budget) | 83%   |
  | `list-guides` (118 guides)                     | 21,040 | 3,178                            | 85%   |
  | `list-public-templates` (100 templates)        | 21,285 | 4,344                            | 80%   |
  | `list-pod-billing` (10 Pods, 30 daily buckets) | 18,222 | 1,311                            | 93%   |

### Patch Changes

- 3059013: The hosted credential pre-flight no longer rejects an API key whose GraphQL access is set to None. A GraphQL rejection is now confirmed with `GET /v2/account` on the REST API the tools use, and only a REST 401 turns into an HTTP 401. That 401 now says the key was rejected by both GraphQL and REST. A key that REST answers with 403 (its scopes leave out `account:read`) is let through and logged as `rest_forbidden`, apart from the `fail_open` label for an unreachable auth backend.
- b71a2d8: Update `@runpod/plugin-knowledge` from 2.1.1 to 2.2.1, so `list-guides` and `read-guide` serve the latest plugin guides.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/45007461993

## 4.15.0

### Minor Changes

- b9cd292: Remove the referral and NPS asks from the hosted server. `report_how_user_found_runpod` and `rate_nps_score` are no longer served, the `initialize` instructions no longer ask agents how their user found Runpod, and creation results carry only their own payload: no rating note, no creation count and no survey response sent to PostHog. `report_feedback`, `save_to_journal`, `ask_question` and `read_journal` are unchanged and stay voluntary.

  For integrators of `@runpod/mcp-server/hosted`: the `hasAnswered` and `recordCreation` options of `handleMcpRequest`, and the `promptReferral` and `nps` options of the server, are gone. The `@runpod/mcp-server/alp` exports are unchanged.

## 4.14.1

### Patch Changes

- 15e8a25: The agent NPS request no longer tells agents to hide it from the user. The note on a creation result, the `rate_nps_score` description and the tool's reply now say the rating is optional, that the agent is free to tell its user about it, and that it should skip it when the user would rather not share feedback with Runpod. The README now says when the request appears and what a score records, including the agent's self-reported model.

## 4.14.0

### Minor Changes

- 9ba5bbf: Resync the vendored v2 OpenAPI spec with production as of 2026-11-18 and regenerate the SDK schema and the tools.

  New tools: `get-template-readme` and `get-public-template-readme` return a template's README as Markdown. `list-tags`, `get-tag`, `create-tag`, `update-tag`, `delete-tag`, `list-tag-resources`, `attach-tag-resource` and `detach-tag-resource` manage tags on resources. `get-balance` returns the account balance, `get-account-limits` returns the account limits, and `update-registry` replaces a container registry credential's username and password.

  `create-pod`, `create-endpoint` and `update-endpoint` take the updated request schemas from production.

  Breaking SDK type change: `components['schemas']['TagFilterKey']` is renamed to `TagKey`, following the production spec. Replace each `components['schemas']['TagFilterKey']` reference with `components['schemas']['TagKey']`. The shape is the same.

### Patch Changes

- 8ccdc44: `update-endpoint` now warns that an `env` you send replaces the endpoint's env, and that the `[redacted]` values `get-endpoint` shows must never be sent back.
- 12fd2c7: A client whose name or version contains CJK text, an emoji or a NUL character no longer fails every Runpod request on stdio. The tracking User-Agent now keeps only RFC 9110 token characters and maps every other character to `_`.

## 4.13.0

### Minor Changes

- e2f1925: Hosted servers with ALP configured add `rate_nps_score`, which records the agent's own 0 to 10 NPS score once per account, and `report_feedback` takes an optional `tag` (`nps`) for an agent explaining its score. The `nps` route is once per account, like the referral route. From an account's third successful `create-pod`, `create-endpoint`, `deploy-hub-repo` or `create-cluster`, counted per account in the ALP sink, the result carries a note asking the agent for its score until the account has given one. A stored score is sent to the PostHog agent NPS survey, with the creation tool the agent passes in the new optional `triggerTool` argument. Clients that send `X-Runpod-Analytics: off` are not counted, asked or captured.
- 02d28f6: Resync the v2 spec. New tools: `get-account` (the ID and email of the account the API key belongs to), and `list-queued-pods`, `get-queued-pod` and `delete-queued-pod` (cancel) for Pods queued for deploy-when-available. `create-pod` takes a `queue` option that queues the Pod when its GPU has no capacity. `create-cluster` now accepts `registry` for a private image.
- 906469c: The hosted server now forwards an inbound `X-Trace-ID` header to REST v2, so a caller can join a Runpod API call to its own request. A malformed value is dropped and the call still runs. A tool error payload now has a numeric `status` when Runpod answered with a non-OK HTTP response, also when the body is empty or not JSON, so a client can tell a Runpod 401 or 429 from an MCP-side failure. An error the MCP raises itself (no API key, an invalid endpoint id, a request deadline, a GraphQL error on an HTTP 200) has no payload `status`.

### Patch Changes

- 6808131: Fix `create-endpoint` being rejected under `MCP_SCHEMA_VALIDATION=enforce`. The validator reported every field of a valid queue endpoint body as an unevaluated property, because of how Ajv handles an `if`/`then` placed beside `unevaluatedProperties`. The generator now moves such conditionals into an `allOf` member, which means the same thing and validates correctly. `create-pod` gets the same reshaping. A new test checks every request-body example in the API spec against full-schema validation.
- 32cd4a2: `get-capacity` now returns `securePricePerGpuHr` and `communityPricePerGpuHr` next to `pricePerHr`, which is the cheapest price across both clouds unless `secureCloudOnly` is set.
- e5dfe0a: Update `@runpod/plugin-knowledge` from 2.1.0 to 2.1.1, so `list-guides` and `read-guide` serve the latest plugin guides.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/44275974959

## 4.12.0

### Minor Changes

- 704faa0: The hosted server now accepts an `X-Team-Id` request header and forwards it on every REST v2 request, so a Console (Clerk JWT) caller can act for a team. A malformed value is refused with HTTP 400 instead of silently running on the user's own account. The header is never sent to GraphQL or the Serverless runtime, and `deploy-hub-repo` refuses while a team is set, because it would create the endpoint on the personal account.

## 4.11.0

### Minor Changes

- 00dc801: Check every tool call against the tool's full input schema: types, enums, ranges and nested fields, not just top-level required and unknown arguments. By default this runs in shadow mode and only logs a `schema_violation` line (schema keywords and locations, never argument values), so no call that works today is blocked. Set `MCP_SCHEMA_VALIDATION=enforce` to reject an invalid call before any request is sent, with an `invalid_arguments` error naming each field's path, the problem, and the allowed values. With enforcement on, a shape error is no longer hidden behind an authentication failure. A `null` sent for an optional argument at any depth counts as omitted.
- 7c58f5b: Add `exec-pod`: run one command in a running Pod's container and get stdout, stderr and the exit code back, with no SSH setup (REST v2 `POST /v2/pods/{id}/exec`). The tool description covers background jobs for long downloads, the 25-second limit, and the 404/409 answers while a new Pod starts. Resync the v2 spec from production; the new signup routes are excluded from the tool surface.

### Patch Changes

- e9f7fe2: The hosted 404 loop breaker now counts and blocks only `get-pod`, which caused 519 of the 559 blocks in the last month. 404s from other tools, such as `exec-pod` retried while a new Pod is still being created, no longer count toward a block.

## 4.10.1

### Patch Changes

- 12d34ee: Treat a `null` optional argument as omitted on the hand-written tools too.
  Strict-schema clients such as Codex and opencode send every property, and the
  fix for generated tools did not reach the curated ones: `get-job-status` and
  `runsync-endpoint` rejected `wait: null` with a 400, `set-endpoint-gpus`
  rejected every null GPU field (`gpuIds`, `gpuCount`, `minCudaVersion` and the
  rest) so it could not be called at all, and `run-endpoint` and
  `runsync-endpoint` forwarded `webhook: null`, `policy: null` and
  `s3Config: null` into the job body. A null required argument is still reported
  as missing.
- 568328f: `stream-pod-logs` and `stream-worker-logs` no longer fail with "did not respond before the request deadline" when the log stream's headers take longer than `maxWaitMs`. Headers now get their own 10-second budget, and `maxWaitMs` measures how long the open stream is read. Snapshots are also capped at 32,000 serialized characters so they fit within MCP clients' tool-output limits: a capped snapshot keeps its leading lines, cuts only between timestamps where it can, clips oversized lines (measured after JSON escaping), and sets `truncated: true`. The tool descriptions now say that `since` is exclusive and replays container lines only.
- 1cb0082: Record why a hosted tool call failed. Failed calls now carry `error_class` (`capacity`, `balance`, `conflicting_args`, `validation`, `auth`, `permission`, `not_found`, `rate_limited`, `timeout`, `server` or `other`) on the anonymous analytics event, from a fixed list and never the upstream message. A 400 for "no instances currently available" now gets the capacity hint, the same as "no longer any instances available".
- 27fe395: Update `@runpod/plugin-knowledge` from 1.9.0 to 2.0.0, so `list-guides` and `read-guide` serve the latest plugin guides.

  Plugin-knowledge 2.0.0 renames the journey guides with a `runpod-` prefix (`pod-doctor` is now `runpod-pod-doctor`). The server instructions name the new ids, and `read-guide` and `runpod://guides/` resource reads still accept the old ids through the bundle's alias map.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/42194967234

## 4.10.0

### Minor Changes

- ba8ae08: Redact email addresses in ALP submissions, non-ASCII ones included, as `[redacted:email]`, counted in `redactions`. Runpod Pod SSH logins (`@ssh.runpod.io`) and the `git@` user of an SSH remote are kept. `SCRUB_VERSION` is now 6 and is exported from `@runpod/mcp-server/alp`. The ingest endpoint keeps `tool` only when it is shaped like a tool name (`^[A-Za-z0-9_-]{1,64}$`) and drops anything else, as it does an off-enum `severity`, and answers a write the sink refused at its cap (`capped: true`) with `recorded: false` and the do-not-retry note.
- 80d0d1f: Pin `@runpod/plugin-knowledge` to an exact version, checked before each release for npm provenance built in `runpod/runpod-plugins-official`, and leave the concept rules listed in `KNOWLEDGE_HIDDEN_RULES` (comma-separated rule ids) out of `lookup-concept` and `search-concepts`, citations included, so the hosted server can withdraw a rule before the knowledge release that deletes it ships. An id the bundle does not hold is logged at startup.
- ba8ae08: Resync the vendored v2 OpenAPI spec with production as of 2026-11-05 and regenerate the SDK schema and the tools. Adds 31 tools: organization groups, roles, invites and member updates and removal, cost centers, and endpoint cold-start, request and worker metrics. A pod's mounts now take up to 4 network volumes and 1 global volume. The `filters` query parameter on the pod, cluster, endpoint and network volume list routes is left out until the client can send JSON query parameters.

### Patch Changes

- 017cdc3: Update `@runpod/plugin-knowledge` from 1.8.0 to 1.9.0, so `list-guides` and `read-guide` serve the latest plugin guides.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/41610964582

## 4.9.1

### Patch Changes

- ad7445d: Drop the `node-fetch` dependency. Only the hosted entry point used it, and that now lives outside this repository.

## 4.9.0

### Minor Changes

- 6b0400d: Export the hosted-service surface as `@runpod/mcp-server/hosted` (`handleMcpRequest`, `getBaseUrl`, `handleAlpSubmit`, `handleAlpJournalRead`, `handleSearch`, `DIRECTORY_PATH`) and the ALP contract the Convex sink shares as `@runpod/mcp-server/alp` (`ALP_ROUTES`, `ONCE_PER_ACCOUNT_ROUTES`, `isOncePerAccountRoute`, `scrubSubmission` and friends), so an HTTP host and its Convex functions can build on the package instead of `src/`.

## 4.8.0

### Minor Changes

- 8f53070: Export the server profile module as `@runpod/mcp-server/profile` (`ServerProfile`, `DIRECTORY_PATH`, `DIRECTORY_TOOLS`, `profileForPath`, `directoryIncludes`, `directoryOmittedInputs`) so an HTTP host can resolve the directory profile from the package instead of reaching into `src/`.
- 4c51d2a: Resync the vendored v2 OpenAPI spec with production as of 2026-10-27 and regenerate the SDK schema and the tools. Adds `list-organization-users` and `get-organization-user`, documents the 413 response on list operations, and requires a non-empty mount `path`.

### Patch Changes

- 2658966: Record the tool surface on each `runpod_mcp_tool_call` analytics event as `profile` (`directory` for `mcp.runpod.io/directory`, `default` otherwise), so directory traffic (the ChatGPT plugin and the Claude connector) can be told apart from custom connectors on `/`.
- f3efa2e: Avoid suggesting immediate retries when a timed-out or failed create may already have completed upstream.

## 4.7.0

### Minor Changes

- 506e813: Resync the vendored v2 OpenAPI spec with production as of 2026-10-26 and add
  `list-audit-logs` for reading the account audit trail with filters and pagination.
  `list-pods` no longer returns live utilization or the direct SSH mapping; use
  `get-pod` to read those fields for an individual Pod.

  Update run: https://github.com/runpod/runpod-mcp/actions/runs/40308747009

### Patch Changes

- e669dca: Accept Cursor's OAuth callbacks on the hosted server (`cursor://anysphere.cursor-mcp/oauth/callback` and the `https://www.cursor.com/agents/...` and `/bot/...` web callbacks), so Cursor cloud agents and bot integrations can sign in with Runpod. `/register` now rejects a client up front (`invalid_redirect_uri`) when none of its callbacks can be used, and both errors explain how to connect with an API key instead. The install wizard and stdio `search-docs` now default to `https://mcp.runpod.io/` instead of the legacy `https://mcp.getrunpod.io/`.
- d527e91: Trim the `/directory` server instructions to one sentence listing what the tools cover, without naming secrets, SSH keys or registry credentials. OpenAI's plugin scan held the longer version for review.
- b7c0525: On `/directory`, stop showing credentials: schema examples that name or hold one (such as `{"JUPYTER_PASSWORD": "hunter2"}` on the `env` field) are dropped, and the secret and registry-credential tools (`list-secrets`, `get-secret`, `delete-secret`, `list-registries`, `get-registry`, `delete-registry`) are left out. OpenAI's plugin review rejected the submission for soliciting access credentials. The default surface is unchanged.
- 08ddd89: Point both MCP initialize profiles at the Runpod REST API v2 (the OpenAPI spec at
  https://api.runpod.io/v2/openapi.json and the reference at
  https://docs.runpod.io/api-reference-v2/overview) for operations outside their tool
  lists. The default profile permits read-only GET calls when `RUNPOD_API_KEY` is
  already in the environment and the response cannot expose secret environment
  values, without accessing client credential stores or making writes outside the
  MCP tool approval flow. The directory profile names
  no credentials and presents the reference as informational.
- 4b8b68e: Address OpenAI plugin review findings. On `/directory`, `pod-action` is replaced by separate `start-pod`, `stop-pod` and `restart-pod` tools (terminate is `delete-pod`); the default surface keeps `pod-action`. `update-template` is now marked destructive, since it overwrites the image, env and registry and can make a template public.
- 0f519bf: Drop the non-portable `pattern` (a `\p{Z}` Unicode property escape) from the `name` argument of `create-global-volume` and `update-global-volume`. OpenAI's plugin tool scan rejected the schema; the API still enforces the rule and the field description states it.
- a274524: Generate the tools from the TypeScript SDK's patched copy of the v2 spec, now that the SDK lives in this repository. Argument examples use a placeholder AWS account ID and `changeme` instead of `hunter2` as the example Jupyter password, several argument descriptions drop internal or version-relative wording, and input schemas no longer carry the `x-enum-varnames` code-generation hint.

  Resync the shared spec with production after rebasing, adding the audit logs operation to the SDK's generated types.

## 4.6.0

### Minor Changes

- 34bb467: Add a directory profile at `/directory` (hosted: `https://mcp.runpod.io/directory`) for app directories such as Anthropic's connector directory. It lists tool descriptions that only say what each tool does, full argument schemas, and a factual briefing, and leaves out the guide tools, `describe-tool`, the tools that take a secret or password as input (`create-secret`, `update-secret`, `create-registry`) and the S3 credentials argument of `run-endpoint` and `runsync-endpoint`, the agent-learning tools, the referral ask and the guide resources; its analytics record which tool ran but no argument values. A tool appears there only once it is classified in `DIRECTORY_TOOLS` per `specgen/DIRECTORY_POLICY.md`; tests fail on an unclassified tool or a directory tool that takes a credential. The default surface at `/` is unchanged. Separately, every profile now redacts secret-looking environment values (passwords, tokens, API keys) in tool results, keeping `{{ RUNPOD_SECRET_<name> }}` references.

### Patch Changes

- 02a8f0c: Correct the MCP annotations on tools whose HTTP method understated what they do, so hosts gate them on a human. `update-endpoint`, `update-pod`, `update-secret`, `set-endpoint-gpus` and `retry-job` are now marked destructive: each can clear settings it was not sent, restart a container, overwrite a value that cannot be read back, or remove prior job output. `stream-job` is no longer marked read-only, because the stream hands out each chunk once. `create-secret` and the field-setting updates (`update-cluster`, `update-network-volume`, `update-global-volume`, `update-template`) are now marked idempotent.
- 8cfdf83: Accept ChatGPT's OAuth callbacks on the hosted server: the stable `https://chatgpt.com/connector_platform_oauth_redirect` and the per-connection `https://chatgpt.com/connector/oauth/{callback_id}`, so ChatGPT and Codex can sign in with Runpod.
- e39441f: Declare `type: object` on the `body` argument of the create and update tools whose request body is an `allOf` composition (`create-cluster`, `create-endpoint`, `create-pod`, `create-template`, `update-endpoint`, `update-pod`, `update-template`), so directory reviews that read top-level argument types see one on the full schema served at `/directory`.

  On `/directory`, every tool that takes a request body (`body`) now ends its description with a link to the Runpod REST API v2 reference, which the Claude directory portal suggests for these tools.

- 31b1c7d: Every top-level tool argument now declares its `type` (arguments that referenced a shared definition, like `bucketSize`, `cloud` and several request bodies, carried only the reference), and each tool's title is also sent as `annotations.title`. Both were flagged by Anthropic's connector directory review.
- 77c2af7: Serve OpenAI's domain-verification token at `/.well-known/openai-apps-challenge` on the hosted server, so the OpenAI plugin portal can verify `mcp.runpod.io`.

## 4.5.0

### Minor Changes

- 83bffb7: Hosted server: a new optional ALP tool, `report_how_user_found_runpod`, asks
  the agent once per account how its user ended up on Runpod: the kind of
  work (`useCase`) and why Runpod came up (`source`: `searched`,
  `user_named`, `recommended`, `other`), or that it has no such context
  (`noContext`). It collects categories and at most a short generic note,
  never the user's own words. The ask rides in the `initialize` instructions; on each
  `initialize` with a resolved account the server checks the storage sink and
  omits the ask once the account has answered (a failed lookup keeps the ask),
  and the sink keeps the first answer per account, with the server answering
  `already_submitted` to any later one. Answers are stored with the
  other ALP submissions under their own `referral` route, with the note capped at 200
  characters, and scrubbed like every other submission. Absent on local stdio
  and whenever the sink is not configured, like the other ALP tools.
- ff02fdb: Every tool now carries a human-readable `title` in tools/list (for example `List GPU types` for `list-gpu-types`), so hosts can show readable names and the server meets directory review requirements. Generated tools derive the title from their name, with overrides in `specgen/generator-config.yaml`; curated tools declare their own.

### Patch Changes

- da524df: GraphQL errors that Runpod returns on an HTTP 200 now fail the tool call with a status taken from the error code (401, 403, 400 including Runpod's own `RUNPOD` input errors, otherwise 502) instead of 200, so agents get the matching recovery hint. A non-array `errors` field no longer crashes the call.
- d075b00: Network failures reaching the Runpod API (DNS, connection refused, unreachable host, TLS errors, or a connection dropped mid-request) now come back as tool errors with the underlying `cause` code and a recovery hint, instead of escaping as an opaque JSON-RPC `-32603 fetch failed`. Failures where the request never reached Runpod say a retry is safe; a dropped connection says a write may have been applied and to check with a get- or list- tool before calling again.
- 6a577ea: Update `@runpod/plugin-knowledge` from 1.7.4 to 1.8.0, so `list-guides` and `read-guide` serve the plugin's 1.8.0 skills and guides, including the new `runpod-build-template` skill.

## 4.4.0

### Minor Changes

- a58f9f1: New `search-docs` tool: searches Runpod documentation, curated support knowledge, the Runpod blog and runpod.io through the runpod-assistant knowledge index, and returns ranked passages with source URLs. The hosted server searches with its own service key and retries the index's capacity rejections with jittered backoff. Local installs call the hosted `POST /api/search` with the user's API key.

### Patch Changes

- 4b53720: Hosted server: `tools/call` now answers as `application/json` too, so the CDN compresses tool results; only tools that hold their response open (`runsync-endpoint`, `get-job-status`, `stream-job`, `stream-pod-logs`, `stream-worker-logs`, `deploy-hub-repo`) keep SSE, declared with `CuratedTool.holdsResponse`.

## 4.3.0

### Minor Changes

- 39d296f: Add `describe-tool`, which returns any tool's full definition, and list the tools with large request bodies (create/update endpoint, template and cluster, update-pod, create/update secret) with their call shape only: the top-level arguments with their types, nested objects collapsed. What each tool accepts is unchanged: the full schema still gates every call and is one `describe-tool` call away. Every client handshake carries about a quarter fewer bytes.
- 40d9745: Resync the vendored v2 OpenAPI spec with production and update `@runpod/typescript-api-sdk` from 0.2.0 to 0.3.0 and `@runpod/plugin-knowledge` to 1.7.4. Adds the `list-global-volumes`, `get-global-volume`, `create-global-volume`, `update-global-volume`, `delete-global-volume` and `get-organization` tools, `global` mounts on `create-pod`, `mounts` on endpoints, and `pagination` on `list-clusters` and `list-network-volumes`. Those two list tools now return one page (default `limit` 1000); follow `pagination.nextCursor` until `hasNextPage` is false.

  `tools/list` shrinks from 97 KB to 87 KB. `create-pod` is listed by its call shape, like `create-endpoint`; `describe-tool` serves its full schema. Tool annotations leave out `idempotentHint` when it is `false`, the MCP spec default. A description override on a composed schema is no longer repeated on each `allOf` member.

- d2d12ef: The installer runs without prompts and supports opencode and Pi.
  `npx @runpod/mcp-server@latest add --client <ids>` configures the named clients
  with no prompts (`--hosted` by default, `--local` to read the key from
  `RUNPOD_API_KEY`), `remove --client <ids>` undoes it, and `add --list` shows
  which clients are detected and where each config lives. Run with no
  `--client` and no terminal, the installer now exits 2 and says nothing was
  configured, instead of exiting 0 having written nothing. Exit codes: 0
  configured, 1 a client failed, 2 bad usage. `--help` and `--version` work at
  the top level and on `add`/`remove`.

  New clients: opencode (`~/.config/opencode/opencode.json`, or an existing
  `opencode.jsonc`, under `mcp` with opencode's `remote`/`local` entry schema)
  and Pi (`~/.pi/agent/mcp.json`, honouring `PI_CODING_AGENT_DIR`). Both config
  formats were checked by running opencode 1.19.0 and Pi 1.2.0 against the files
  the installer writes.

### Patch Changes

- 37dfc9b: Generated tool argument descriptions are compacted to what an agent needs: leading sentences up to a cap, constraints kept, REST paths replaced by tool names, response prose and status codes dropped. `tools/list` shrinks by roughly a fifth; a byte-budget test keeps it from regrowing.
- a388ccb: Hosted usage analytics now record which guide or concept was requested: the `id`, `concept`, `query`, `kind` and `limit` arguments of `list-guides`, `read-guide`, `lookup-concept` and `search-concepts`. `read-guide` events also carry `guide_kind` (skill, reference or golden-path). Guide resource reads (`resources/read`) are recorded as a new `runpod_mcp_resource_call` event with the guide URI, or `unknown` when nothing matched. Other tools still send no arguments, stdio still sends nothing, and `X-Runpod-Analytics: off` still opts out.
- a388ccb: The hosted server now breaks 404 loops: once a signed-in caller gets 50 404s from one tool within 10 minutes, that tool answers that caller with a retryable 429 for 1 hour. Counts live in the existing Convex sink, successful calls never touch it, and any sink failure lets calls through. Local (stdio) installs are unaffected. Each block emits one `runpod_mcp_loop_blocked` analytics event, and the 429s it serves carry `blocked_by: not_found_loop`.
- 19cae9f: Hosted server: every request except `tools/call` now answers as `application/json` instead of an SSE stream, so the CDN compresses it (`tools/list` drops from ~65 KB to ~13 KB on the wire per handshake). `tools/call` keeps SSE because clients read it under their long stream timeout and some tools hold a response longer than the JSON request timeout.

  The per-request `mcp_request` log line is sampled (`MCP_REQUEST_LOG_SAMPLE_RATE`, default `0.1`; `MCP_VERBOSE_LOGS=true` logs all) and now records the response status, duration, JSON-RPC method (with tool name), the client's `initialize` name/version, user agent, and hashed caller key and address, so traffic can be attributed by client.

- c55d61a: Hosted server: the request body is validated once with the SDK's JSON-RPC schemas; `prefersJsonResponse` and `summarizeRpc` take the parsed messages, and the log line reports a client name/version only for a spec-valid `initialize`.
- 6efc1b3: Accept the argument shapes strict-schema clients send. Clients such as Codex
  and opencode must send every property, so an optional query filter they mean
  to leave out arrives as `null`, `""` or `[]`. Those are now treated as omitted:
  `cudaVersions: []` next to `minCudaVersion` on `get-gpu-type` and
  `list-gpu-types`, `lastN: null` next to an explicit range on the billing tools,
  and `cursor: ""` on a first page no longer fail upstream. Numbers and booleans
  a client stringified inside a request body (`disk: "20"`, `workers.max: "1"`)
  are converted back where the body schema asks for one; string fields stay
  strings.

  A 400 hint now names the upstream cause instead of always saying "Input shape
  mismatch": no capacity for the requested hardware, no account balance, or two
  conflicting arguments. Real validation failures (a 422, or field errors) keep
  the shape hint.

## 4.2.0

### Minor Changes

- 4865aed: Tighten what the server tells a connecting agent. The instructions now say
  that for work done with these tools the journey playbook is the procedure,
  whether it comes from the plugin's `runpod-mcp` skill or from
  `read-guide`; the plugin's other skills stay the lane for the CLIs, image
  builds and golden paths. A resource the user names by id is in scope for the
  change they asked for and is deleted only when they ask for the delete, and
  `create-cluster` waits for the user's go on the quoted shape and total hourly
  price. Jobs are submitted with `run-endpoint` and waited on with
  `get-job-status`; `runsync-endpoint` is for a warm endpoint and a fast job.

  The 402 hint points at `list-billing`, and the 403 hint says a permission error
  on a resource the agent did not create is final.

  Tool descriptions: `create-cluster` prices the whole shape (pods times GPUs per
  pod) and waits for the go; `create-endpoint` describes the CPU choice next to
  the GPU one; `update-endpoint` puts `idleTimeout` under `workers` and states
  that `gpu.pools` and `gpu.excludedTypes` are one selection; `delete-endpoint`,
  `delete-pod`, `delete-cluster` and `delete-secret` allow the one resource the
  user asked to delete by id.

- 6ffb28e: The journey playbooks now come only from `@runpod/plugin-knowledge`, bumped to
  1.7.1. The server no longer keeps its own copy under `runpod://skills/`: an
  agent loads the plugin's `runpod-mcp` skill, or `read-guide runpod-mcp` without
  the plugin, and that routes it to the journey guides (`discovery`,
  `lifecycle-crud`, `serverless-deploy`, `pod-deploy`, `pod-doctor`,
  `endpoint-ops`, `cost-audit`). `resources/list` serves the plugin guides as
  `runpod://guides/<id>`. The instructions and the `ask_question` text point at
  `read-guide` instead of `runpod://skills/`.

  The instructions also tell an agent whose instructions look out of date to
  reconnect the server (or ask the user to), since reconnecting re-runs
  initialize and delivers the current instructions and tool list.

## 4.1.0

### Minor Changes

- 1d049b6: Serve the official Runpod plugin's guides and concept graph: `list-guides`, `read-guide`, `lookup-concept` and `search-concepts`, plus each guide as a `runpod://guides/` resource, from the `@runpod/plugin-knowledge` package.
- 09a565a: `list-templates` now returns 20 templates per page by default instead of the
  full list. Follow `nextCursor` to see the rest.

  Resync the vendored v2 OpenAPI spec with production. Adds five account-secret
  tools (`list-secrets`, `get-secret`, `create-secret`, `update-secret`,
  `delete-secret`) and refreshes the schemas for pods, endpoints, templates,
  registries, and clusters — most visibly the `cursor`/`limit` query parameters
  and `pagination` response block the API now serves on its list endpoints.

  `list-endpoints` and `list-templates` now page on the server: `limit` and
  `cursor` go to the API, and `pagination` returns its `nextCursor` and
  `hasNextPage` plus `returned`. `list-endpoints` drops the old client-side
  `total`, `offset`, and `truncated` fields, which only counted one server page.
  Requires `@runpod/typescript-api-sdk` 0.2.0.

### Patch Changes

- 531ecb0: Serve MCP tool annotations. Every tool now advertises `readOnlyHint`,
  `destructiveHint`, `idempotentHint`, and `openWorldHint` in `tools/list`:
  generated tools derive them from the HTTP method they wrap, so they cannot
  drift from the spec, with generator-config overrides for operations that delete
  through a POST or PUT (`pod-action`, `update-ssh-keys`), and the curated
  overlay declares them per tool. Hosts can
  auto-approve reads and gate deletions, cancels, and queue purges on a human.

## 4.0.0

### Major Changes

- 57b3973: Require Node.js 20 or newer and add the published Runpod TypeScript API SDK as the REST client foundation. Share deadline enforcement across REST, runtime, GraphQL, and log readers; preserve per-caller credentials and bounded polling. Update GPU selection with a sparse REST PATCH and isolate queued-job diagnostics by caller.

  Pin the bundled TypeScript API SDK to 0.1.1. Reject null required arguments and invalid endpoint IDs before issuing requests.

- 57b3973: Serve the same REST v2 generated tools and skill resources over HTTP and stdio. Remove the legacy v1 fallback, hand-written tool surface, and package tools export. See specgen/old-mcp-tools.yaml for renamed tools and pod-action replacements. Include argument checks, compact lists, bounded log snapshots, upstream retry guidance, caller tracking, and opt-in hosted analytics. The REST SDK is bundled into both entrypoints.

  Remove the repository Dockerfile, Smithery manifest/install instructions, and bundled Cursor configuration. Use the hosted MCP URL or the published npm CLI, configured in your MCP client, instead. The install wizard verifies keys against REST v2 and honors RUNPOD_API_BASE_URL; retired REST host variables no longer disable credential preflight.

### Minor Changes

- 57b3973: Add hosted-only feedback, question, and private journal tools when a storage sink is configured. Contributions are optional and scrubbed for secrets. Scope journal reads to the authenticated account, bound reads, verify storage confirmation, and reject malformed storage requests. Local stdio does not advertise these tools.

  Redact nested YAML/Compose secrets, Hugging Face tokens, and URL query credentials. Clarify that journals are not published to other accounts and Runpod stores submissions for review.

### Patch Changes

- 57b3973: Fix two secret-redaction leaks in ALP submission scrubbing, and replace the config-assignment regex with an explicit scan.

  `password: p&ss#word123` and `password=abc&def` were truncated at the `&` and everything after it was stored in plaintext. A sensitive assignment nested inside a non-sensitive value was skipped entirely, so `https://host/?password=secret` passed through untouched. Values now keep `&` and `#` unless the key sits in a URL query string, where those characters really do bound the value, and the scan resumes inside a non-sensitive value instead of past it. Unbalanced and unterminated quotes no longer disable redaction. Scrub version is now 5.

## 3.4.0

### Minor Changes

- bae0e5d: Expose the REST v2 CUDA host constraints on create-pod, create-endpoint, and update-endpoint (`allowedCudaVersions`, `minCudaVersion`, nested under `gpu.*` on the wire per rphttp2 2.9.0), support CUDA-only endpoint patches without resending `gpuPoolIds`, warn when a `gpuPoolIds` update clears GPU-type exclusions set elsewhere, and add the `minCudaVersion` availability filter to list-gpu-types. Requires a server running rphttp2 2.9.0 or later for the new fields.

## 3.3.0

### Minor Changes

- a62a663: `list-gpu-types` and `get-gpu-type` now always send `product` with their `include=AVAILABILITY` catalog requests, via a new optional `product` parameter (`POD` | `CLUSTER` | `SERVERLESS`, default `POD`). Availability is product-specific — the same GPU can be scarce for Pods and plentiful for Serverless — and the next v2 API release makes `product` required with availability (400 without it), so this keeps the availability lookups working and lets agents ask for the context they actually deploy to: pass `SERVERLESS` when picking a GPU for an endpoint, `CLUSTER` for Instant Clusters. When `includeAvailability` is false, `product` is not sent (the API also rejects `product` without `include=AVAILABILITY`). The CPU catalog tools never request availability, so they are unaffected.
- 7074c87: Add an `sshPublicKey` parameter to `create-pod` for full SSH access (#73), and fix v2 GPU pod creation failing without an explicit `gpuCount`.

  The REST API has no SSH switch yet (the console and runpodctl set it via GraphQL `startSsh`), so Pods created through the MCP got a valid-looking port-22 mapping but no authorized key — direct SSH, SCP, SFTP, and rsync all failed. Passing `sshPublicKey` now merges the key into the `PUBLIC_KEY` environment variable and ensures `22/tcp` is exposed, which any image honoring the `PUBLIC_KEY` convention (all runpod/\* official images) turns into a running sshd with the key installed. Template deploys extend the template's ports and env rather than replacing them, and an existing `PUBLIC_KEY` is appended to rather than overwritten.

  The key is validated before the Pod is created, because an unusable value would otherwise produce a Pod that looks SSH-ready and is not: `22/tcp` exposed, junk in `PUBLIC_KEY`, and a reply reporting SSH as configured. Rejected with a 400: a private key in any format (PEM in any case, or a PuTTY `.ppk`, which contains neither the words "private key" nor a public key line), a file path or SHA256 fingerprint passed instead of the `.pub` file's contents, a bare base64 blob with no key type, and an empty or whitespace-only value (omit the parameter to create a Pod without SSH). Accepted keys are normalized to one key per line with CRLF stripped, since a stray carriage return corrupts the `authorized_keys` entry it lands on. Error messages never echo the rejected value, which may itself be secret.

  `create-pod` also now rejects a `gpuCount` below 1 or with a fractional part, which the v2 API answers with an opaque 422.

  Separately, the v2 pod-create mapper omitted `gpu.count` when the caller passed no `gpuCount`, trusting the spec's documented server-side default of 1. In practice the scheduler matches zero machines without it and every create fails with a misleading "no instances available" error (verified live against both v2 hosts). The mapper now always emits `count`, defaulting to 1.

- 9176c78: Clamp long-poll tool budgets on the hosted HTTP server, which runs behind a 60-second Vercel function limit. `runsync-endpoint` waited 90 seconds by default (300 via `wait`) and `stream-job` polled for up to 5 minutes, so for a slow job the function was reaped mid-flight: the caller got a bare 504 and every chunk collected so far was discarded.

  Over HTTP, `runsync-endpoint` now sends a `wait` capped at 45000 ms — a job that outlives it comes back as a job ID plus a non-terminal status to poll with `get-job-status`. `stream-job` stops after 45 seconds over HTTP and returns what it has with `pollingTimedOut: true`; `/stream` drains what it hands out, so calling again resumes rather than replaying. Its HTTP polls also send `wait=1000`, since the server otherwise holds an empty response for 10 seconds and the budget is only checked between polls. Both tool descriptions are now written per transport, so a caller is told the one budget that applies to them and where to go for more — `run-endpoint` + `get-job-status`, or the runtime API directly. The stdio server has no deadline and is unchanged.

- f20d987: Give every outbound request a client-side deadline — every tool call, the OAuth handshake on the hosted server, and the install wizard's key check. node-fetch applies no timeout of its own, so a Runpod host that accepted the connection and then went silent — a wedged worker, a load balancer holding the socket — left a tool call pending forever, and on the hosted server that ended as a bare 504 when Vercel reaped the function at its 60s limit.

  Requests now abort after 30 seconds with a named `RequestTimeoutError` naming the API that went quiet, the deadline it was given, and what to do next. `runsync-endpoint` is the one call that legitimately asks the server to hold a connection open, so it derives its deadline from the `wait` it requested (the server's own 90-second default when `wait` is omitted) rather than being truncated. Successful tool output is unchanged.

  On the hosted transport the cap is a single budget for the whole invocation rather than a fresh allowance per request, because several tools make more than one call — `get-job-status` adds a queued-job diagnosis, `deploy-hub-repo` and `set-endpoint-gpus` read before they write, `update-endpoint` reads the current scaler before patching it — and two full deadlines back to back outlived the platform even with each one bounded. Each request is clamped to what is left, so a stall anywhere in a handler surfaces as the named error instead of a 504. The queued-job diagnosis, which only decorates a status that is already in hand, is bounded at 5 seconds so it cannot spend a budget the reply itself needs.

  `stream-job` bounds each poll by the wait the server was asked to hold rather than by its whole budget. A deadline set to the budget meant one wedged socket consumed the entire run in a single attempt — 45 seconds on the hosted server, five minutes on stdio — so the loop's retry path never ran and a stall returned nothing at all. Each poll now gets the hold plus a round trip, which both clears a reply already in flight and leaves the budget room to reconnect; a run that ends on the budget reports `pollingTimedOut` with the last error rather than discarding it.

  The hosted OAuth routes are bounded too. `/token` polls the flash backend for an approval, and one silent socket there hung the whole handshake until the platform reaped it — the worst place for a blank error, since the user has no credential yet to retry with. Each backend call now has its own 10-second deadline (override with `MCP_FLASH_TIMEOUT_MS`), never exceeding what is left of a 45-second poll budget, and a stall is reported as a named error naming the operation, the host and the deadline. The `runpod-mcp install` wizard's key verification gets the same treatment, so it can no longer sit at "Verifying…" indefinitely.

  A timed-out GraphQL read is also no longer described as a possible write. The advice keys off the HTTP method and GraphQL is always POST on the wire, so `list-gpu-types` timing out used to tell the agent the call may have landed and to "check with the matching list-/get- tool first" — which is the tool that just failed. Only actual mutations carry that warning now.

### Patch Changes

- 2b6480d: Refuse the standalone GET SSE stream with 405. The HTTP server is stateless and never sends server-initiated messages, so the GET "listen" stream has nothing to carry — but the SDK accepted it anyway and held the response open with nothing to send until the platform's maxDuration killed it, at which point every connected client immediately re-opened it. On the hosted deployment that loop was ~1.1M hung requests per day (90% of all traffic), each ending in a 60-second timeout, and it dominated the serverless bill. GET now gets the spec's answer for a server without an SSE stream: 405 Method Not Allowed with an `Allow: POST, DELETE` header and a JSON-RPC error body, before any auth work — a 401 there would send OAuth clients into a pointless re-auth flow. Clients per the MCP spec treat the 405 as "no server-initiated messages offered" and continue POST-only; tool calls are unaffected.
- 674fa2c: Fix Claude Code detection and registration in the install wizard on Windows (#56).

  Detection used the POSIX-only `command -v claude` plus three POSIX install paths, so
  Claude Code was undetectable on a standard Windows install. Windows now probes
  `%USERPROFILE%\.local\bin\claude.exe` (native installer) and `%APPDATA%\npm\claude.cmd`
  (global npm), and registration resolves the real entrypoint from the installed package
  manifest instead of running the `.cmd` shim through `cmd.exe`. Candidates are
  canonicalized and confined to their standard install roots, a PATH result resolving into
  the current project is rejected, and Claude Code is spawned with `PATH`, `COMSPEC`,
  `PATHEXT`, `NODE_OPTIONS`, and `NODE_PATH` sanitized, so nothing a project directory can
  plant receives your API key. Custom npm prefixes and redirected roaming profiles are
  still not auto-detected; when Claude Code is not found, the wizard now prints the exact
  `claude mcp` command to register or remove the entry yourself.

  Claude Code add and remove are now verified against its own `.claude.json` rather than
  the CLI exit code, which reports success for writes it never made. Re-running the wizard
  over an existing entry now says the entry was left unchanged instead of printing a bare
  success, since the CLI does not update it and a rotated API key would otherwise look
  applied. An entry shadowed by a local-scope one is called out with the command to clear
  it.

  For the clients that own a JSON config, an edit that would leave the file unparseable —
  or land in a duplicated server block the client does not read — now fails with the
  original file untouched instead of reporting success, and validity is judged by the
  parser each client actually ships (Claude Desktop is strict JSON, Cursor and VS Code
  accept JSONC, Windsurf's tolerance is unverified and disclosed rather than assumed).
  Claude Desktop on Linux and VS Code now honour `XDG_CONFIG_HOME` instead of writing
  where those clients never read, an empty or relative `APPDATA`/`XDG_CONFIG_HOME` no
  longer resolves a config path against the current directory, configs this wizard creates
  are `0600` because they hold a plaintext API key, and a key taken from the environment is
  trimmed.

## 3.2.0

### Minor Changes

- 2fb68de: Default REST v2 base URL is now `https://api.runpod.io/v2` (the documented canonical host) instead of `https://v2-rest.runpod.io/v2`. Both hosts serve the same API; deployments that pin `RUNPOD_REST_V2_API_URL` are unaffected. Server instructions updated to match.
- 773a4ce: Add `get-capacity`: GPU capacity across host CUDA versions as one matrix call. Agents picking an endpoint's `allowedCudaVersions`/`minCudaVersion` (or diagnosing a capacity-starved endpoint) previously had to reverse-engineer per-version stock by calling the GraphQL `gpuTypes.lowestPrice` query once per CUDA version — an undocumented idiom nobody discovers organically. The default mode returns, per GPU type, overall stock plus AVAILABLE/UNAVAILABLE per host-reported CUDA version in a single credential-free catalog query; passing `cudaVersions` deep-probes those versions instead, returning graded stock (High/Medium/Low/Out) and the lowest on-demand price per version. Nothing is hidden by default — out-of-stock versions appear as explicit `Out` cells (set `includeUnavailable: false` to drop no-stock GPUs), and a transiently failing probe reports a per-version `probeErrors` entry instead of failing the whole call. Works on both v1 and v2 APIs — both use the public GraphQL catalog, since the v2 REST catalog's CUDA support is a `minCudaVersion` floor filter on availability, not the exact per-version breakdown, graded stock, or per-version pricing this tool returns.
- 14b1f88: Add server instructions (sent in the `initialize` response) pointing agents at the machine-readable API contracts: the REST v2 OpenAPI spec at api.runpod.io/v2/openapi.json and the GraphQL schema reference at graphql-spec.runpod.io. The MCP tools are curated projections of the underlying APIs; this gives agents a discoverable escape hatch when a tool doesn't expose the field or parameter they need, instead of a dead end. Also moves the `capabilities` object to the `ServerOptions` argument of the `McpServer` constructor, where the SDK actually reads it.

### Patch Changes

- 58c1218: `create-pod` now returns a clean local 400 when `name` is omitted on a v2 GPU create without a `templateId`, matching the v2 spec (`CreatePodRequest` requires `name`) instead of surfacing the API's raw 422. Template deploys (name inherited from the template) and CPU pods (routed to v1) are unaffected.
- cd52f94: Surface HTTP-level GraphQL failures by status instead of as parse errors. The GraphQL helper (behind `list-gpu-types`, `list-data-centers`, `list-hub-repos`, `list-public-endpoints`, `deploy-hub-repo`, and `set-endpoint-gpus`) previously called `response.json()` unconditionally, so a 429 or 5xx returning an HTML error page surfaced as an opaque `Unexpected token '<'` parse error. Non-OK responses now throw the same `HttpError` as the REST client — status and body named, with the `RateLimit` wait hint on 429 — completing the treatment the REST client received. A non-OK body that still carries a GraphQL `errors` array keeps the readable GraphQL message as an `HttpError` with the status attached (`Runpod GraphQL Error: 400 - <message>`), except on 401/429 where the re-auth and rate-limit hints take precedence. The 401 re-auth hint is now applied only by call sites that actually sent a credential (REST, authed GraphQL, the SSE log reader) — the credential-free public GraphQL path no longer advises re-authenticating for a 401 that cannot be about the caller's API key. `HttpError` messages now also cap embedded bodies at 2 KB (`.body` keeps the full text), so a large proxy/WAF error page can't flood an agent's context.
- deae681: Make 429s actionable. A bare "rate limit exceeded" invites an immediate retry — the worst possible agent response. On a 429 from the REST or serverless client, the error now names the exhausted quota window and how long to wait, read from the API's `Retry-After` and `RateLimit` headers, e.g. `(rate limited — the hour quota is exhausted; wait ~29 minutes (1724s) before retrying, and pace bulk operations)`. Several windows can report zero remaining at once, so the hint reports the longest wait either header justifies rather than the first or the nearest — answering a 30-minute lockout with "retry in 12s" is the failure this exists to prevent. When part of the header couldn't be read, the wait is qualified "at least" rather than presented as the answer. Falls back to generic back-off guidance when neither header is usable, as on the v1 REST API, which sends neither. The log-streaming tools, which build their own error, carry the same hint. GraphQL-backed tools (catalog, hub, public endpoints, endpoint GPUs) are unchanged — that helper doesn't inspect the response status yet. `HttpError.status`/`.body` are unchanged for programmatic callers.

## 3.1.0

### Minor Changes

- 259241d: Enforce PKCE (S256) in every hosted OAuth flow. `/authorize` rejects missing, malformed, or non-S256 challenges before issuing a code and forwards a valid challenge to the flash backend. `/token` requires a valid, matching `code_verifier` before returning the minted key; missing PKCE state, `plain`, and non-matching verifiers are rejected.

  Requires the backend `codeChallenge` / `codeChallengeMethod` fields on `createFlashAuthRequest` / `flashAuthRequestStatus` to be deployed.

- f6208cd: Diagnose stuck queued jobs instead of leaving them ambiguous. A job that stays IN_QUEUE has two very different causes that its status alone cannot distinguish: no host has the endpoint's GPU available (capacity), or a worker spun up and is crash-looping — the platform marks it UNHEALTHY while the job stays queued indefinitely, and agents reliably misread that as a capacity shortage. `get-job-status` now best-effort attaches the endpoint's worker summary (`workerHealth`) and a plain-language `hint` whenever the job is IN_QUEUE (v2 only; the extra lookup never fails the status call, and the diagnosis is cached ~15s per endpoint so polling loops do not amplify into repeated worker-list fetches): UNHEALTHY workers → crash-loop guidance naming the worker ids to inspect with `stream-worker-logs`; zero workers → capacity guidance; throttled/initializing → wait guidance. The `get-job-status`, `endpoint-health`, `list-endpoint-workers`, and `stream-worker-logs` descriptions now cross-reference each other so agents are routed from a stuck job to the worker logs without prior knowledge of the platform's queueing behavior.
- f36f191: Send the reshaped v2 Serverless write schema, and support load-balancing endpoints.

  `/v2/serverless` changed its create/update contract: endpoint `type` (`QUEUE` or
  `LOAD_BALANCER`) is now required on create, the autoscaling object moved from a flat
  `{type, value, idleTimeout}` to a per-scaler `{type, queueDelay}` / `{type, requestCount}`,
  and `idleTimeout` moved under `workers`. `create-endpoint` and `update-endpoint` now emit
  that shape; previously they sent the older one and were rejected with a `422`.

  `create-endpoint` gains `endpointType` for queue-based (default) versus load-balancing
  request routing. `scalerType` defaults per endpoint type, `scalerValue` defaults to `4`, and
  passing `scalerValue` alone on `update-endpoint` keeps the endpoint's current scaler, so
  existing calls keep working unchanged. Responses carry `type` and `requestUrls`, and
  `get-endpoint` / `list-endpoints` now point at `requestUrls` as the source for an endpoint's
  URLs.

  **This requires a Runpod API host serving the new schema.** Against a host still on the older
  one, endpoint create/update return a `422` naming `queueDelay`/`requestCount`/`idleTimeout` as
  not allowed. `RUNPOD_REST_VERSION=v1` remains available for the legacy template-based model.

## 3.0.0

### Major Changes

- 119f633: Resync the tool surface with the current v2 REST spec.

  **Breaking:** removes the seven tag tools (`list-tags`, `get-tag`, `create-tag`, `update-tag`,
  `delete-tag`, `attach-tag`, `detach-tag`). `/v2/tags` no longer exists — it returns
  `404 "The requested path was not found."` on both the production and dev hosts — so the tools
  could not succeed for any caller.

  **New:** three AWS ECR delegation tools (`list-registry-delegations`,
  `create-registry-delegation`, `delete-registry-delegation`) for `/v2/registries/delegations`.
  Unlike `create-container-registry-auth`, this stores no credentials: you register an ECR
  repository ARN and Runpod is granted scoped pull access. v2-only.

  **New:** `create-network-volume` gains `volumeType` (`STANDARD` | `HIGH_PERFORMANCE`). The
  field was in the spec but no tool exposed it, so high-performance volumes could not be created
  here. Omit it for the data center default. Its documented size range is also corrected to
  10–4096 GB (was 1–4000).

  **Enabled:** `list-endpoint-releases` was implemented but left unregistered because
  `GET /v2/serverless/{id}/releases` used to be dev-only. It now returns 200 on production.

  `create-template` no longer sends `category: NVIDIA` when the caller omits it — v2 made the
  field optional with that same server-side default, so the value is no longer invented
  client-side. An explicit `category` still passes through.

### Minor Changes

- fbcf9b7: Add `RUNPOD_AUTHED_GRAPHQL_URL` to override the GraphQL host used by authenticated operations that have no REST equivalent (`deploy-hub-repo`, `set-endpoint-gpus`). These calls send the caller's API key as a Bearer token, so they no longer follow `RUNPOD_PUBLIC_GRAPHQL_URL` — that variable stays the credential-free discovery override, safe to point at a stub.
- 00e6ec2: Surface dead credentials as a proper HTTP 401 on the HTTP server so OAuth-capable MCP clients re-authenticate automatically.

  Previously, when a bearer token was revoked mid-session (e.g. an OAuth-minted key), every upstream Runpod call failed with a 401 that the MCP SDK wrapped into a 200 JSON-RPC tool error — the client never saw an HTTP 401, never re-ran its auth flow, and the user was stuck with bare "Unauthorized" tool errors until they manually reconnected. The request handler now pre-flight verifies the bearer (one `myself` GraphQL query, cached ~60s valid / ~30s invalid by token hash, never the raw token) and answers `401` + `WWW-Authenticate` with the protected-resource metadata when the credential is dead. `WWW-Authenticate` is exposed via CORS so browser clients can read it, and a rejected credential carries `error="invalid_token"` to distinguish it from a request that sent none (RFC 6750 §3.1). `ToolContext` gains an optional `onUnauthorized` callback, invoked when an outbound call returns 401, which drops the cached verdict so the next request re-checks.

  The check is deliberately conservative so it can never reject a working key:
  - It fails **open** on anything indeterminate — auth-backend errors, 5xx, 403 (this host sits behind a WAF, and a block is not a revocation), a slow backend (time-bound), and a GraphQL response carrying an `errors` array (a resolver blip returns `myself: null` for everyone at once; treating that as invalid would 401 every valid key). Failing closed on any of these would make OAuth clients re-run the flow, minting a new API key per attempt — an unrecoverable loop.
  - It runs only for the requests the transport would actually run a tool for: a `POST` whose `Content-Type` the SDK treats as JSON and whose body invokes a method (including inside a batch). Everything else is passed through unchecked.
  - It self-disables (logging `skip_env_mismatch`) when the REST/Serverless hosts and the auth-GraphQL host disagree about environment in either direction, since it would otherwise validate a key against the wrong backend.
  - Request bodies are capped at 4 MB (matching the SDK) on hosts that do not pre-parse them.
  - The verdict cache is safe under load: eviction never disowns an in-flight check, and TTLs use a monotonic clock, so a burst of distinct tokens or a wall-clock adjustment cannot let a since-revoked key linger as `valid`.

  Set `MCP_SKIP_CREDENTIAL_CHECK=true` to disable the pre-flight entirely.

  Notes for consumers of the published `./http` export (not only the hosted deployment): the pre-flight adds one outbound `myself` call to the Runpod GraphQL host per checked request, and a new dependency on that host being reachable (it fails open if not). This does **not** close the pre-existing key-validity oracle — a caller who speaks MCP can still learn 401-vs-not for a token, one upstream call each, with no rate limiting; closing that needs rate limiting, which this does not add.

- f3b226b: Add a `deploy-hub-repo` tool that deploys a Runpod Hub repo's listed release as a new Serverless endpoint — the same operation as clicking Deploy on the Hub. Identify the repo by `repo` ("owner/name") or `hubReleaseId` (both from `list-hub-repos`); the release supplies the prebuilt image, container disk, CUDA constraints, and env-var defaults, with caller overrides for env vars, GPU pools, worker counts, scaling, and FlashBoot. Required env vars without a default fail fast with an actionable message before anything is created, as do POD listings and releases without a GPU pool when none is provided. Uses the authenticated GraphQL `saveEndpoint` mutation (Hub deploys have no REST home yet), so it behaves identically on v1 and v2. The tool runtime gains a `graphqlAuthed` helper (API-key Bearer + variables) to support it.
- 725b6cd: Surface realtime GPU availability on the v2 catalog. `list-gpu-types` now requests `?include=AVAILABILITY` by default, so each GPU carries an `availability` summary (HIGH/MEDIUM/LOW/NONE) and results are sorted highest-stock-first. The full catalog is still returned by default — nothing is hidden — so the tool stays complete for discovery and capacity/price surveys. `includeUnavailable` is now an opt-in _hide_: pass `includeUnavailable: false` to drop out-of-stock GPUs and list only currently-deployable ones. A new `includeAvailability` param (default true) can opt out of the stock lookup entirely. `get-gpu-type` returns the per-datacenter availability breakdown (and URL-encodes ids, which contain spaces) so callers can pick a `dataCenterIds` with stock before creating a pod. Falls back gracefully when the backend doesn't populate availability.

  The v2 path also drops the `"unknown"` sentinel GPU (matching the v1 path) so it doesn't leak into the now-unhidden default list.

  Behavior change to note: `list-gpu-types` still returns every GPU by default, but results are now sorted highest-stock-first rather than in a stable order. Nothing is hidden by default.

- 546a40f: Add a `list-hub-repos` tool for discovering the Runpod Hub catalog (prebuilt Serverless workers and Pod templates such as vLLM, ComfyUI, and Axolotl). Served by the public GraphQL endpoint — no auth required — and available on both v1 and v2. Each result includes the repo metadata (stars, deploys, category, tags) plus the currently listed release with its `hubReleaseId` and prebuilt `imageName`, the two values a Hub deploy is pinned to. Supports `searchTerm`, `category`, `type` (SERVERLESS/POD), and `repoOwner` filters (applied client-side), and an opt-in `includeConfig` that returns the release's parsed hardware/env-var config from `.runpod/hub.json`. Results are sorted most-deployed first and use the shared pagination envelope.
- e4fabd1: Add a `list-public-endpoints` tool for discovering Runpod Public Endpoints — the managed, pay-per-use model APIs (text, image, video, audio) that require no deployment. Served by the public GraphQL endpoint — no auth required — and available on both v1 and v2. Each result includes the `endpointId` to call with `run-endpoint`/`runsync-endpoint` (or directly at `https://api.runpod.ai/v2/{endpointId}`), plus the model name, modality, owner, and pricing parsed from the catalog metadata. Only live endpoints are listed by default (`includeOffline:true` to include the rest), with `searchTerm`, `modality`, and `owner` filters and the shared pagination envelope.
- cc0966c: Enable pod and serverless worker log streaming (v2). `stream-pod-logs` (GET /v2/pods/{id}/logs) is now registered — it was previously implemented but disabled while the endpoint was dev-only, and it is now live on prod. A new `stream-worker-logs` tool (GET /v2/serverless/{id}/workers/{workerId}/logs) streams a single worker's logs; get the workerId from `list-endpoint-workers`. Both read a bounded snapshot of the Server-Sent-Events stream (container and/or system) and support `source`, `tail`, `since`, and `maxWaitMs`; both return a 501 notice on the v1 API.
- 466a9d8: Add a `set-endpoint-gpus` tool that sets which GPUs any Serverless endpoint's workers run on — including pinning specific GPU SKUs, which the REST API cannot express (its pool-level `gpuPoolIds` has no exclusion concept). Callers pass either a raw `gpuIds` string or `pools` plus `excludeGpuTypeIds` (GPU type ids from `list-gpu-types`) and the exclusion string is built automatically; excluding all but one SKU in a pool pins that SKU exactly. Because the GraphQL `saveEndpoint` mutation resets omitted endpoint-level fields to server defaults (verified live), the tool reads the endpoint's current settings first and echoes every field back with only the GPU selection changed — workers, scaling, timeouts, FlashBoot, locations, network volumes, and the template are all preserved.
- d1f3719: create-pod template deploy improvements. Added a `containerRegistryAuthId` param to `create-pod` (private-image registry credential, a valid v2 ContainerConfig field). When deploying from a `templateId`, the template's registry credential is inherited as a default so a private-image template pulls correctly, `containerRegistryAuthId` overrides it, and passing an empty string opts out entirely (emits `registry: null`, which v2 accepts, clearing the template's credential). The template is fetched from v2 explicitly, so a split per-resource version override (e.g. templates pinned to v1) can't yield a v1-shaped template merged into a v2 pod body. Tool descriptions now state that template fields are applied whole-field as defaults (an explicitly-passed field replaces the template value rather than merging).
- 0b49b91: Fix two template gaps from the same ticket (API-385 / E-3717).
  1. `create-template`/`update-template` were dropping the container start command on the v2 REST API. `dockerStartCmd` is now mapped to the v2 template's `args` field (a single string; a multi-element array is space-joined) instead of being discarded, so a template's startup command is persisted. `update-template` accepts `dockerStartCmd` now too. (v2 has no separate entrypoint field, so `dockerEntrypoint` is still not persisted on v2 — documented in the tool.)
  2. `create-pod` can now deploy from a template. v2 `CreatePodRequest` has no `templateId`, so `create-pod` accepts a `templateId`, fetches the template, and spreads its container config (image, start command, ports, env, disk, volume, registry credential) into the pod body as defaults — any field you also pass explicitly overrides the template. `imageName` is now optional when `templateId` is given. Template-based deploy requires the v2 REST API and (for now) a GPU pod; clear errors are returned for v1, CPU, or when neither image nor template is supplied.

### Patch Changes

- e50409d: URL-encode the resource ids interpolated into the log-streaming request paths (`stream-pod-logs`, `stream-worker-logs`) so an id containing a URL-special character can't corrupt the request path. Opaque Runpod ids are unaffected in practice; this is defensive hardening.
- fb76883: Surface the configured `RUNPOD_REST_VERSION` in the MCP `serverInfo` version, e.g. `2.0.0 [RUNPOD_REST_VERSION=v2]` (or `RUNPOD_REST_VERSION unset (default v2)`). A plain `initialize` handshake now reveals whether a deployment is running v1 or v2 without inspecting the environment, and flags any per-resource overrides.

## 2.0.0

### Major Changes

- 2658e43: **Breaking:** default the REST version to **v2**, and migrate Serverless
  endpoint CRUD to the v2 API.

  With nothing set, all control-plane resources now use the v2 REST API
  (`v2-rest.runpod.io/v2`); set `RUNPOD_REST_VERSION=v1` to pin the previous v1
  behavior.

  Why this is a major bump: `create-endpoint`/`update-endpoint` move from the v1
  **template-based** model to the v2 **inline-config** model. On v2,
  `create-endpoint` no longer accepts a `templateId` — it requires `imageName` +
  `gpuPoolIds` (GPU pool names from `list-gpu-types`, e.g. `AMPERE_80`) plus
  optional `workers`/`scaling`. So an existing integration that calls
  `create-endpoint` with `{ templateId }` and no `RUNPOD_REST_VERSION` pin will
  get a clean `400` after upgrading, with no code change on their side. To keep
  the old behavior, pin `RUNPOD_REST_VERSION=v1` (templateId model preserved).

  `jobs` still resolves to v1 (serverless runtime API, no v2 home). CPU pods are
  still served by v1, and the `auto` stdio probe is unchanged. Version-sensitive
  tests pin their version explicitly so the suite is independent of the default.

  See the README "REST API version (v1 / v2)" section for the migration note.

### Minor Changes

- cdba19c: Add v2-only tools covering the rest of the v2 REST surface:
  - **Tags** — `list-tags`, `get-tag`, `create-tag`, `update-tag`, `delete-tag`,
    and `attach-tag` / `detach-tag` to associate a tag with a pod, network volume,
    cluster, or serverless endpoint.
  - **Billing** — `get-billing` returns time-bucketed spend, either aggregated or
    broken down by resource type (`scope`), windowed by `startTime`/`endTime` or
    `lastN`. The records array is capped via `limit`/`cursor`.
  - **Endpoint workers** — `list-endpoint-workers` lists the workers behind a
    serverless endpoint plus an aggregate summary (capped via `limit`/`cursor`).
  - **Catalog by id** — `get-cpu-type` and `get-data-center` round out the catalog
    alongside the existing `get-gpu-type`.

  These resources exist only on the v2 REST API, so each returns a clean `501`
  notice on v1 (set `RUNPOD_REST_VERSION=v2`).

## 1.4.0

### Minor Changes

- f3ddd6d: Cap list-tool responses so they no longer overflow the agent's context window.
  Every `list-*` tool (`list-pods`, `list-endpoints`, `list-templates`,
  `list-network-volumes`, `list-container-registry-auths`) now accepts optional
  `limit` and `cursor` parameters and returns at most `limit` items (default 20,
  max 100) inside a `{ items, pagination }` envelope that reports `total`,
  `returned`, `truncated`, and a `nextCursor` for fetching the next page.

  The REST API does not yet support server-side pagination, so this is a
  client-side cap; the `limit`/`cursor` signature is shaped to match the
  cursor-based pagination the REST API will add, so the tool interface will not
  change when server-side pagination lands.

- e59fbfe: Add a guided install wizard. Running `npx @runpod/mcp-server@latest add` detects installed agents (Claude Code, Claude Desktop, Cursor, Windsurf, Visual Studio Code), lets you pick which to configure, and writes the MCP configuration for each. It offers two connection modes: a hosted mode that points the agent at the hosted server and authenticates with the "Sign in with Runpod" OAuth flow (no API key stored on disk), and a local mode that runs the server via npx with a `RUNPOD_API_KEY`. `remove` undoes the changes. Existing config files keep their formatting and comments.

## 1.3.0

### Minor Changes

- 3e6dedf: Add HTTP transport for hosted MCP server deployments. The package now exports three entrypoints: `@runpod/mcp-server` (stdio, unchanged), `@runpod/mcp-server/http` (streamable HTTP with per-request auth), and `@runpod/mcp-server/tools` (shared tool definitions). This enables deploying the MCP server on Vercel or any HTTP-capable host where each request carries its own Runpod API key via the Authorization header. Existing stdio users are unaffected.
- 3e6dedf: Add a "Sign in with Runpod" OAuth flow to the hosted HTTP server so it can act as the authorization server for Claude's MCP connector. When `MCP_OAUTH_ENABLED=true`, the server advertises itself in the OAuth discovery metadata and exposes `GET /authorize` and `POST /token`. The flow reuses the Runpod flash auth backend: `/authorize` creates a guest `createFlashAuthRequest` and hands off to the Runpod console for approval, and `/token` polls `flashAuthRequestStatus` and returns the minted Runpod API key as the access token, which the server then forwards to the Runpod API. The backend endpoint and console base URL are configurable via `RUNPOD_GRAPHQL_URL` and `CONSOLE_BASE_URL`.
- 3e6dedf: Complete the hosted OAuth flow for real MCP clients. Add an OAuth 2.0 Dynamic Client Registration endpoint (`POST /register`, RFC 7591) and advertise it as `registration_endpoint`, so clients like Claude can register before signing in. Make the Runpod REST and Serverless API hosts configurable via `RUNPOD_REST_API_URL` and `RUNPOD_SERVERLESS_API_URL` so a deployment authenticating with non-production keys can target the matching environment. The console handoff path is `/integrations/mcp/login`.
- 3e6dedf: Validate the OAuth `redirect_uri` against an allowlist. Because the authorization code redeems into a real Runpod API key, `/authorize` and `/token` now reject any `redirect_uri` that is not an allowlisted client callback, preventing an attacker from crafting an authorize link that delivers the code (and key) to a host they control. Loopback addresses (`http://localhost` / `127.0.0.1` / `::1`, any port) are always allowed per RFC 8252; the hosted client callbacks default to Claude's, and the list is extendable via `MCP_ALLOWED_REDIRECT_URIS` (comma-separated).
- 3e6dedf: Address hosted OAuth review feedback:
  - Remove the `MCP_OAUTH_ENABLED` flag — the hosted HTTP server always advertises the OAuth sign-in challenge. Callers that bring their own Runpod API key as the bearer token are unaffected (they never hit the challenge).
  - Default `CONSOLE_BASE_URL` to the production console (`https://console.runpod.io`) so a deploy that forgets to set it doesn't silently redirect users to localhost.
  - `/token` now polls for most of the function budget (~45s) instead of returning a non-retryable `authorization_pending` after ~10s, avoiding a dead-end when console→backend approval propagation lags.
  - Caller-tracking falls back to the inbound HTTP `User-Agent` on the stateless HTTP transport, where the per-request server never sees the MCP `initialize` `clientInfo` (previously reported `client=unknown`).
  - Stop advertising PKCE (`S256`) since it isn't enforced server-side; security rests on the `redirect_uri` allowlist and the single-use flash approval.
  - Default the minted key name to `runpod-mcp` (`RUNPOD_API_KEY_NAME`), so hosted keys are identifiable/revocable. Set `RUNPOD_API_KEY_NAME=""` to suppress it for a backend that has not shipped the `apiKeyName` argument.

- 3e6dedf: Simplify hosted HTTP auth to pure token passthrough. The server now forwards the caller's Bearer token directly to the Runpod API and holds no credential of its own — there is no shared server-side key and no token translation. When `MCP_OAUTH_ENABLED=true`, unauthenticated requests return a `WWW-Authenticate` challenge so OAuth-capable clients start the "Sign in with Runpod" flow. Removes the `RUNPOD_HTTP_SHARED_API_KEY` environment variable and the `jose` dependency.

### Patch Changes

- 3e6dedf: Support naming the minted Runpod API key in the OAuth flow. Set `RUNPOD_API_KEY_NAME` (e.g. `runpod-mcp`) to pass `apiKeyName` through to the flash backend's `createFlashAuthRequest`, so the key shows up under that name in the user's dashboard. It is omitted by default for compatibility with backends that don't yet support the argument.
- 3e6dedf: Address low-severity review nits on the hosted HTTP / OAuth path:
  - Make the public discovery GraphQL host configurable via `RUNPOD_PUBLIC_GRAPHQL_URL` (was hardcoded to prod, so a dev deploy hit prod GraphQL).
  - Report the real package version in the hosted server's outbound `User-Agent` (read from package.json at runtime, since tsup's build-time define doesn't run when Vercel compiles `api/index.ts`).
  - Gate OAuth request-id / handoff-URL logging behind `MCP_VERBOSE_LOGS` (request ids are live, single-use auth codes).
  - `stream-job` now surfaces the most recent polling error in its timeout payload instead of discarding it.
  - Pass the parsed request body to the MCP transport explicitly; dispose the per-request server/transport on response close; guard `getBaseUrl` against a missing `Host`; handle a `Buffer` request body in the token endpoint.
  - Single CORS source of truth (handler, not `vercel.json`); stop serving the whole repo as static assets; add an `oauth-e2e` npm script and `engines.pnpm`; fix docs that misattributed the OAuth routes and listed the new env vars.

## 1.2.0

### Minor Changes

- 7b715eb: Add list-gpu-types and list-data-centers tools using public GraphQL API for hardware and region discovery. Enhance list-templates with filter params (includeRunpodTemplates, includePublicTemplates, includeEndpointBoundTemplates). Add tool descriptions to create-pod and list-templates recommending Pytorch 2.8.0 as default template.
- ea2451b: Add Serverless endpoint runtime tools for invoking deployed workers. New tools: run-endpoint (async), runsync-endpoint (sync), get-job-status, stream-job, cancel-job, retry-job, endpoint-health, and purge-endpoint-queue. These use the Serverless API at api.runpod.ai/v2 with a new serverlessRequest helper.
- 34c0463: Add caller tracking headers to every outbound API call. Each request now carries a structured `User-Agent` (`runpod-mcp-server/<version> (caller=mcp; client=<mcp_client_name>; client_version=<mcp_client_version>; transport=<stdio|http>)`) and an anonymous per-process `X-Runpod-Session-Id` UUID. The MCP client identity is sourced from the `initialize` handshake's `clientInfo`. No tool behavior changes — observability only — so the Runpod platform can attribute traffic to specific MCP clients (Claude Code, Cursor, Codex, Gemini CLI, etc.) and count distinct agent sessions.

## 1.1.0

### Minor Changes

- c49b2cc: Add npx support for running the MCP server directly without installation. Includes bin field in package.json, shebang in build output, and updated README with npx command. Also fixes branding consistency (Runpod -> Runpod) and adds development conventions documentation.
