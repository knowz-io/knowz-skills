---
name: knowz-save
description: >-
  Save something to a Knowz vault. Use only when the user asks to save or record it in Knowz.
---

# Save to Knowz

Save only what the user asked to keep.

1. Draft an entry that makes sense on its own later: what it is about, what was decided or learned, and why. Give it a specific title.
2. Call `list_vaults`. If more than one vault fits, ask the user to choose.
3. Call `search_knowledge` with the title in that vault. If a close match exists, offer to edit it instead (see knowz-amend).
4. Show the exact title, vault and text, and wait for a yes.
5. Call `create_knowledge` once with the title, text, `vaultId` and tags. Report that it was saved and where.

Never save passwords, API keys, tokens, payment card numbers, health records or government ID numbers. If the text contains any, stop and tell the user.
