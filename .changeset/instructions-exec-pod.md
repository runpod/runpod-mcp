---
'@runpod/mcp-server': patch
---

Server instructions now point agents at `exec-pod` for running commands in a Pod. The old line said the tools manage infrastructure only and do not do SSH sessions, which predates `exec-pod` and led agents to hand command-only setup tasks back to the user. The new text also states the call limits: argv without a shell, 1 MiB per output stream, a 25-second wait (a timed-out command is stopped, except on a sandboxed runtime), and a 409 while the container starts. Interactive SSH sessions, terminals, file transfer and local image builds are still named as out of scope.
