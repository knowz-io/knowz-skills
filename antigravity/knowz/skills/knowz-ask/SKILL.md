---
name: knowz-ask
description: >-
  Ask an AI-powered question against the user's Knowz vaults and get an answer grounded in stored knowledge with sources. Use when the user asks why something was decided, how something works in their own notes, or wants a synthesized answer rather than a list of hits.
---

# Ask Knowz

For requests to find or use credentials, licenses or secret references, stop here and route
to `knowz-secrets`. Never queue a value, query Knowledge for it or pass it to another agent.

For authorized research, honor explicit scope, trusted project routing, agent consent, privacy, encryption and offline settings. Never switch identities or bypass a private miss or denial. Use concise, non-sensitive terms only. Never send credentials, code or private prompts. Without a binding, use `search_knowledge` directly without `vaultId` on the authorized connection. A missing binding is not a connection failure. Keep shared tenants off. For one vault pass `vaultId` and `includeChildVaults: false`. Parallelize independent approved routes, then focus on source vaults. Verify important claims against current code and docs. Report material sources, scope and gaps. Distinguish zero hits from expired authentication, denied access, connectivity errors or a missing local index. Research never grants write access. Start research with search and synthesize locally. Use cloud Q&A only for a separately authorized question in the same scope.

1. Call the Knowz MCP tool `ask_question` with the user's question. Pass `vaultId` when the question belongs to one vault; use `list_vaults` first if you need the ID.
2. For broad or high-stakes questions (architecture, compliance, anything where a missed source matters) set `researchMode` to true.
3. Return the answer together with the sources the tool cites. Keep the citations; do not strip them.
4. If the tool reports weak or no evidence, relay that. Never fill gaps with unsupported claims, and offer to run `knowz-search` for the raw items.

This skill is read-only.
