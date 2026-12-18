---
'@runpod/mcp-server': minor
---

Add tools for the files on a global volume: `list-global-volume-files`, `create-global-volume-upload-urls`, `create-global-volume-download-urls`, `delete-global-volume-files`, and `list-global-volume-tokens` for what was issued. The URL tools return one signed URL per file and move no bytes: the agent sends or fetches each file with its own HTTP client, so file contents never pass through the server. The session-token operation, which returns S3 credentials for a whole volume, is excluded from the tool surface.
