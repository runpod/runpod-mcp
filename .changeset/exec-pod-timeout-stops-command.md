---
'@runpod/mcp-server': patch
---

`exec-pod` now says that a command still running at `timeoutSeconds` is stopped (on a Pod with a sandboxed runtime it keeps running), so longer work has to be started detached, with `nohup` or in a detached `tmux` session, and its output logged to a file. Because the stop can fail without `timedOut` saying so, it says to check that a command that is not safe to run twice is no longer running, for example with `ps`, before repeating it. It also says that a Pod whose container is still starting answers `409` "Pod container is starting", even once the Pod reports `RUNNING`, and that the call should be retried shortly.
