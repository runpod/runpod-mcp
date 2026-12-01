---
'@runpod/mcp-server': minor
---

Failed tool calls now carry a machine-readable error envelope in `structuredContent`: `code` (one of 13), `message`, `temporary` (whether repeating the same call is safe), `retry_after_ms` (from `Retry-After` and `RateLimit` on a 429), `upstream_status`, and `details`/`recovery` where they help. An agent can branch on why a call failed and when to retry it without parsing the text, which is unchanged. See `docs/configuration.md`.

Two recovery hints in the text change to match the envelope: a 408 on a non-idempotent write is now reported as possibly applied (`outcome_unknown`), like a 5xx; and a `deploy-hub-repo` whose catalog read fails, before anything is deployed, is no longer reported as possibly applied.
