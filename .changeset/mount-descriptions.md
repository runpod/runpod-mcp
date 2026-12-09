---
'@runpod/mcp-server': patch
---

Correct the storage mount descriptions in `create-pod` and `create-cluster`. They said a Pod takes one network volume and that its mounts cannot change after creation; a Pod takes up to four network volumes plus one global or external volume, and `update-pod`'s `mounts` field mounts, moves or unmounts them. The volume references no longer point at `UpdatePodMounts`, a schema those tools do not carry.
