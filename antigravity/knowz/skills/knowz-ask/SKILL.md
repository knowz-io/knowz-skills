---
name: knowz-ask
description: >-
  Use for explicit Knowz Ask requests or authorized server-side synthesis when compiling many sources saves work. Use Search for ordinary questions, prior decisions and conventions.
---

# Ask Knowz

For requests to find or use credentials, licenses or secret references, stop here and route
to `knowz-secrets`. Never queue a value, query Knowledge for it or pass it to another agent.

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault.

For authorized research, honor explicit scope, trusted project routing, agent consent, privacy, encryption and offline settings. Never switch identities or bypass a private miss or denial. Use concise, non-sensitive terms only. Never send credentials, code or private prompts. Without a binding, use `search_knowledge` directly without `vaultId` on the authorized connection. A missing binding is not a connection failure. Keep shared tenants off. For one vault pass `vaultId` and `includeChildVaults: false`. Parallelize independent approved routes, then focus on source vaults. Verify important claims against current code and docs. Report material sources, scope and gaps. Distinguish zero hits from expired authentication, denied access, connectivity errors or a missing local index. Research never grants write access. Start research with search and synthesize locally. Use cloud Q&A only for a separately authorized question in the same scope.

1. For ordinary questions use Search and cite verified hits. Stop there.
2. For authorized synthesis only, call `ask_question` with a concise, safe question and the approved `vaultId`. Use research mode only when requested and supported.
3. Return the answer together with the sources the tool cites. Keep the citations; do not strip them.
4. If the tool reports weak or no evidence, relay that. Never fill gaps with unsupported claims, and offer to run `knowz-search` for the raw items.

This skill is read-only.
