---
'@runpod/mcp-server': minor
---

Update `@runpod/typescript-api-sdk` from ^2.1.0 to ^2.2.0 and regenerate the tools from its v2 OpenAPI spec.

The `create-pod` and `create-endpoint` tools accept an optional `Idempotency-Key`. Retry with the same key and body within 24 hours to avoid creating a duplicate resource.

Update run: https://github.com/runpod/runpod-mcp/actions/runs/49366853166
