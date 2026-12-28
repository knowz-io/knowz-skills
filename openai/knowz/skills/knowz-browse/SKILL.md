---
name: knowz-browse
description: >-
  Show what the user's Knowz vaults hold: vaults, topics and items. Use when the user wants to look around Knowz or find the right vault.
---

# Browse Knowz vaults

1. Call `list_vaults`, with `includeStats` set to true if the user wants item counts. Show each vault's name, description and parent vault.
2. To look inside one vault, call `list_vault_contents` with its ID. For subjects across vaults, call `list_topics`.
3. If the user limits the request to one vault, do not list the others.
4. Label results with the vault they came from.

This skill only reads.
