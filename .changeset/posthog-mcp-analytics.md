---
'@runpod/mcp-server': minor
---

Add opt-in PostHog MCP Analytics (`@posthog/mcp`) on the hosted path. It is off unless the deployment sets `POSTHOG_MCP_SDK=on` with `POSTHOG_API_KEY`, and it runs beside the existing usage events. Tool schemas and results do not change, and clients that send `X-Runpod-Analytics: off` are never instrumented. Local stdio never sends anything.
