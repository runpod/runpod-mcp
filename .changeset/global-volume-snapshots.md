---
'@runpod/mcp-server': minor
---

Add tools for global volume snapshots and forks: `list-global-volume-snapshots`, `get-global-volume-snapshot`, `create-global-volume-snapshot`, `update-global-volume-snapshot` to rename one, `delete-global-volume-snapshot` and `list-global-volume-forks`. `create-global-volume` takes `source` to create the volume as a fork of another, as it is now or as of one of its snapshots. Restoring a snapshot is such a fork under a new name; a volume is never rolled back in place. A fork copies no data, bills for storage like any global volume, and keeps its source volume and snapshot from being deleted while it exists.
