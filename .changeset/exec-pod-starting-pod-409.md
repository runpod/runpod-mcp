---
'@runpod/mcp-server': patch
---

`exec-pod` and the server instructions no longer say that a Pod that was just created can answer `404` for about 10 seconds before `409` "Pod container is starting": a Pod whose container is starting answers `409` from the start.
