---
'@runpod/mcp-server': minor
---

The directory profile (`/directory`) now serves hosted text models only. `list-public-endpoints` leaves out image, video and audio models there, and `run-endpoint`, `runsync-endpoint` and `retry-job` refuse a job on one. The check runs on the server against the Public Endpoint catalog.

Jobs on your own Serverless endpoints still run on `/directory`. They now wait for that check, and when the catalog can't be read the server first confirms the endpoint is yours with one account lookup. A job on a hosted text model is refused with a retryable 503 until the catalog can be read again.

Directory descriptions for the ECR delegation tools now say what a delegation is, and three descriptions no longer name operations that aren't tools. One of those corrections also changes the default surface: the `allowedCudaVersions` argument of `create-template` no longer refers to `createPod`. Nothing else on the default surface changes.
