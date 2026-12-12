---
name: knowz-search
description: >-
  Search the user's Knowz vaults semantically. Use when the user wants prior art, past decisions, conventions, examples, or a broad lookup across stored knowledge. For a synthesized answer use knowz-ask; to explore vault structure use knowz-browse.
---

# Search Knowz vaults

Use the Knowz MCP tools bundled with this plugin (server `mcp`; tools such as `search_knowledge` and `list_vaults`).

1. If the user named a vault, resolve its ID with `list_vaults`. If they did not, search without a vault filter and say which vaults the results came from.
2. Call `search_knowledge` with the user's query in natural language. Use `limit` 5–10. Pass `vaultId` when the user is working inside one vault so results from unrelated projects are not blended.
3. Present each hit as: title, vault, one-line summary, last updated date, and the item ID.
4. Offer to open a hit in full with `get_knowledge_item`. Do not paraphrase content you have not read; quote or summarize only what the tool returned.
5. If nothing relevant comes back, say so plainly instead of guessing, and suggest a narrower or differently worded query.

This skill is read-only. It never writes to a vault.
