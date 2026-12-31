---
name: knowz-search
description: >-
  Default Knowz lookup for questions, prior decisions, architecture, patterns and examples. Answer from retrieved evidence and cite sources. Use Browse for vault structure.
---

# Search Knowz vaults

For requests to find or use credentials, licenses or secret references, stop here and route
to `knowz-secrets`. Never queue a value, query Knowledge for it or pass it to another agent.

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault.

For authorized research, honor explicit scope, trusted project routing, agent consent, privacy, encryption and offline settings. Never switch identities or bypass a private miss or denial. Use concise, non-sensitive terms only. Never send credentials, code or private prompts. Without a binding, use `search_knowledge` directly without `vaultId` on the authorized connection. A missing binding is not a connection failure. Keep shared tenants off. For one vault pass `vaultId` and `includeChildVaults: false`. Parallelize independent approved routes, then focus on source vaults. Verify important claims against current code and docs. Report material sources, scope and gaps. Distinguish zero hits from expired authentication, denied access, connectivity errors or a missing local index. Research never grants write access.

Use the Knowz MCP tools bundled with this plugin (server `mcp`; tools such as `search_knowledge` and `list_vaults`).

1. Resolve a named vault with `list_vaults` only if its ID is unknown. Keep explicit and project restrictions.
2. Call `search_knowledge` with short approved terms. Use `limit` 5–10. Pass `vaultId` when the user is working inside one vault so results from unrelated projects are not blended.
3. Present each hit as: title, vault, one-line summary, last updated date, and the item ID.
4. Offer to open a hit in full with `get_knowledge_item`. Do not paraphrase content you have not read; quote or summarize only what the tool returned.
5. If nothing relevant comes back, say so plainly instead of guessing, and suggest a narrower or differently worded query.

This skill is read-only. It never writes to a vault.
