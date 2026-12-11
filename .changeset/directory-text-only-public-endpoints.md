---
'@runpod/mcp-server': minor
---

The directory profile (`/directory`) now serves hosted text models only. `list-public-endpoints` leaves out image, video and audio models there, and `run-endpoint` and `runsync-endpoint` refuse a job sent to one. The check runs on the server against the Public Endpoint catalog. Jobs on your own Serverless endpoints, and everything on the default surface, are unchanged.

Directory descriptions for the ECR delegation tools now say what a delegation is, and three descriptions no longer name operations that aren't tools.
