---
name: knowz-search
description: >-
  Search the user's Knowz vaults by meaning. Use when the user asks to find past decisions, notes, conventions or examples in Knowz. For one written answer use knowz-ask; to see what vaults exist use knowz-browse.
---

# Search Knowz vaults

1. If the user names a vault and its ID is unknown, call `list_vaults` to find it. Stay inside the vault they named.
2. Call `search_knowledge` with a few short terms and a `limit` of 5 to 10. Pass `vaultId` when the question belongs to one vault.
3. Show each hit's title, vault, one-line summary and last updated date.
4. Offer to open a hit with `get_knowledge_item`. Quote or summarize only what the tools returned.
5. If nothing relevant comes back, say so and suggest different words. A sign-in or access error is not an empty result: report it as what it is.

Do not put passwords, API keys or other credentials in a query. This skill only reads.
