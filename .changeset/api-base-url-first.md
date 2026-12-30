---
'@runpod/mcp-server': patch
---

The server instructions now open with the API base URLs for code that calls Runpod over HTTP, and with a one-request check that tells a bad API key from a wrong URL. The URL was near the end before, past the point where some clients cut instructions off.
