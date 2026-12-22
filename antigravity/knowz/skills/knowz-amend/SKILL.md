---
name: knowz-amend
description: >-
  Apply a targeted edit to an existing Knowz vault item without retyping it: fix a typo, add a line, change a tag, append a caveat. Use when the user describes a delta to knowledge that already exists.
---

# Amend a Knowz item

**Sensitive content comes first.** For saving, finding, rotating or using credentials,
licenses, private messages or secret references, use `knowz-secrets` before ordinary knowledge
actions. Default new private secrets to the intended user's managed vault. Preserve existing
custody. Never queue, search for, repeat or delegate a value, including on failure. Stop on
sensitive pending items. Continue only with independently sanitized text and authorized references.

1. Find the item: use the ID if the user gave one, otherwise `search_knowledge` and confirm the right match with the user. Read it with `get_knowledge_item` before editing.
2. Write the instruction as the delta only (for example "add a note that this does not apply to the EU region"), not a rewritten full body.
3. Show the user the instruction and target item, and wait for a clear yes.
4. Call `amend_knowledge_async` with the item `id`, the `instruction`, and a deterministic GUID `amendRequestId` (reuse the same GUID across retries; never include timestamps or retry counters). It returns immediately; poll `get_amend_request_status` until the status reaches a terminal state (`completed`, `staleBase`, `failed`, or `cancelled`) — the server does not use `io.modelcontextprotocol/tasks`. Fall back to deprecated `amend_knowledge` only if `amend_knowledge_async` is unavailable on an older self-hosted server.
5. If the status is `staleBase`, `failed`, or `cancelled`, report it and ask what to do. Never fall back to creating a duplicate item.
6. If the connected MCP server also exposes SEP-2640 playbooks (`knowz-vault-amend` via `io.modelcontextprotocol/skills`), submit the amendment once — never duplicate writes across this skill and the server playbook.
7. Never include secrets in an amendment.
