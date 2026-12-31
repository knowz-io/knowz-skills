---
name: knowz-browse
description: >-
  Browse what exists in the user's Knowz vaults: vault list, recent items, topics and tags. Use when the user wants to explore, orient themselves, or find the right vault before saving or searching.
---

# Browse Knowz vaults

For requests to find or use credentials, licenses or secret references, stop here and route
to `knowz-secrets`. Never queue a value, query Knowledge for it or pass it to another agent.

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault.

For authorized research, honor explicit scope, trusted project routing, agent consent, privacy, encryption and offline settings. Never switch identities or bypass a private miss or denial. Use concise, non-sensitive terms only. Never send credentials, code or private prompts. Without a binding, use `search_knowledge` directly without `vaultId` on the authorized connection. A missing binding is not a connection failure. Keep shared tenants off. For one vault pass `vaultId` and `includeChildVaults: false`. Parallelize independent approved routes, then focus on source vaults. Verify important claims against current code and docs. Report material sources, scope and gaps. Distinguish zero hits from expired authentication, denied access, connectivity errors or a missing local index. Research never grants write access. Skip account-wide topics and vault listings when restricted to one vault.

1. For authorized account-wide browsing call `list_vaults` (set `includeStats` to true when the user wants item counts). Show vault name, description, and parent vault so the hierarchy is clear.
2. To look inside one vault, call `list_vault_contents` for structure, or `search_knowledge` with that `vaultId` and a broad query; for recent activity, sort by what the tool returns as most recently updated.
3. Report vaults the connection can see. Do not mix results from different vaults into one summary without labeling each one.

This skill is read-only.
