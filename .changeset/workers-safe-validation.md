---
'@runpod/mcp-server': minor
---

Run on runtimes that forbid generating code or drawing random values while a module loads, such as Cloudflare Workers. The build now ships precompiled argument validators as `@runpod/mcp-server/validators`, and `usePrecompiledValidators` (exported from `@runpod/mcp-server/hosted`) makes tool calls check their arguments with them. Nothing changes for a server that does not call it.
