---
name: knowz-save
description: >-
  Save a decision, pattern, convention, workaround, or durable learning to the right Knowz vault. Use only when the user shares an insight worth keeping or explicitly asks to save something to Knowz.
---

# Save to Knowz

**Sensitive content comes first.** For saving, finding, rotating or using credentials,
licenses, private messages or secret references, use `knowz-secrets` before ordinary knowledge
actions. Default new private secrets to the intended user's managed vault. Preserve existing
custody. Never queue, search for, repeat or delegate a value, including on failure. Stop on
sensitive pending items. Continue only with independently sanitized text and authorized references.

For pending applications, vendor threads, deadlines or holds, offer a dated personal check-back via `knowz-followup` once the item ID is known. Schedule it only on request.

### Related files

For related files such as one project's logo variants, prefer one knowledge item with multiple attachments. Search the chosen vault for the collection before upload. Propose updating the matching item in place with a stable title, project and asset tags, and a short index of filenames and uses. Keep separate items for different access rules, vaults, or independent lifecycles.

After confirmation, use the existing ID or create the collection once. Inspect current attachment metadata (name, type, size and ID) before downloading only the needed files. Upload only missing files with `upload_file`, then call `attach_files` with `targetType: "knowledge"`, the same `targetId` and batches of up to 100 `fileRecordIds`. Re-read the item to verify the links before retrying any partial failure. Report gaps without creating fallback notes or deleting originals. With the CLI, use `knowz knowledge attach <id> <files...>` for an ordinary item.

Saving is always user-directed. Never save in the background, and never save conversation content the user did not ask to keep.

1. Draft the entry from what the user wants kept. Make it self-contained, because it will be found later by semantic search:
   - `[CONTEXT]` where and why this came up
   - `[INSIGHT]` the reusable knowledge
   - `[RATIONALE]` why this decision or approach won
   - `[TAGS]` category, technology, domain keywords
   Title it `{Category}: {descriptive summary}` (Decision, Pattern, Convention, Workaround, Note).
2. Pick the vault. Call `list_vaults`; if more than one is a plausible fit, ask the user to choose. Always pass the chosen `vaultId`.
3. Check for duplicates: call `search_knowledge` with the title scoped to that vault. If a close match exists, offer: create anyway, skip, or amend the existing item (see `knowz-amend`). Prefer amending over creating a near-duplicate.
4. Show the user the exact title, vault, and body, and wait for a clear yes before writing.
5. For a new item only, call `create_knowledge` with the title, body, `vaultId`, and tags. Report the new item ID.
6. If the connected MCP server also exposes SEP-2640 playbooks (`knowz-vault-capture` via `io.modelcontextprotocol/skills`), execute the capture once — never duplicate writes across this skill and the server playbook.
7. Never put passwords, API keys, tokens, or other secrets in an entry. If the content contains any, stop and tell the user.
