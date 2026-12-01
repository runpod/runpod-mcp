---
'@runpod/mcp-server': patch
---

Three recovery hints in failed tool results now point the agent the right way. A 408 on a create, update, delete or job submission is reported as possibly applied (`outcome_unknown`), like a 5xx, so the agent checks before resubmitting instead of risking a duplicate. A `deploy-hub-repo` whose catalog read fails, before anything is deployed, is no longer reported as possibly applied, so the agent can retry it. Calling a tool name the server does not serve now returns close tool-name suggestions instead of advice to verify a resource id.
