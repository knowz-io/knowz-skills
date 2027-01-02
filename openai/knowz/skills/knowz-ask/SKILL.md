---
name: knowz-ask
description: >-
  Answer a question from the user's Knowz vaults, with sources. Use when the user asks Knowz why something was decided or how something works, and wants a written answer rather than a list of hits.
---

# Ask Knowz

1. Call `ask_question` with the user's question. Pass `vaultId` when it belongs to one vault; call `list_vaults` if the ID is unknown.
2. Set `researchMode` to true for broad questions where a missed source would matter.
3. Give the answer with the sources the tool cites.
4. If the tool reports weak or no evidence, say so. Do not fill the gap with a guess. Offer to list the raw items with `search_knowledge`.

This skill only reads.
