---
'@runpod/mcp-server': minor
---

Bound `tools/list` for hosts that cap how many tools one model can hold. VS Code gives a model 128 tools for the whole session, its built-in tools and every connected server included, and silently drops the rest; with about 140 tools this server used to lose a third of its surface. For VS Code and Copilot clients the server now lists the 46 tools a Runpod task needs first, plus `find-tools` and `call-tool`. `RUNPOD_MCP_TOOL_BUDGET` sets the number for any other client, and `off` turns the bound off. Nothing becomes unreachable: `find-tools` searches the whole surface, `describe-tool` still serves a hidden tool's schema, `call-tool` runs it, and a direct `tools/call` by name keeps working. The initialize briefing says so. The directory profile is unchanged: it lists every tool with its full schema and never serves the bridge tools.
