---
'@runpod/mcp-server': minor
---

The `initialize` briefing now has the agent wait for the user's go before any billable create, restate the price when it changes, and list what it created when the work is done. Until now only `create-cluster` waited for a go, and other creates needed only the hourly price stated first. With nobody to reply, such as a scheduled or headless run, the agent puts the plan and its price in its output, creates only what the task asked for, and never creates a cluster.
