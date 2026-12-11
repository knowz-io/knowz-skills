---
name: knowz-browse
description: >-
  Browse what exists in the user's Knowz vaults: vault list, recent items, topics and tags. Use when the user wants to explore, orient themselves, or find the right vault before saving or searching.
---

# Browse Knowz vaults

1. Call `list_vaults` (set `includeStats` to true when the user wants item counts). Show vault name, description, and parent vault so the hierarchy is clear.
2. To look inside one vault, call `list_vault_contents` or `list_topics` for structure, or `search_knowledge` with that `vaultId` and a broad query; for recent activity, sort by what the tool returns as most recently updated.
3. Report vaults the connection can see. Do not mix results from different vaults into one summary without labeling each one.

This skill is read-only.
