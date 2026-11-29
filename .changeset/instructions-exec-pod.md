---
'@runpod/mcp-server': patch
---

Server instructions now point agents at `exec-pod` for running commands in a Pod. The old line said the tools manage infrastructure only and do not do SSH sessions, which predates `exec-pod` and led agents to hand command-only setup tasks back to the user. Interactive SSH sessions, terminals, file transfer and local image builds are still named as out of scope.
