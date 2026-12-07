---
name: knowz-amend
description: >-
  Apply a targeted edit to an existing Knowz vault item without retyping it: fix a typo, add a line, change a tag, append a caveat. Use when the user describes a delta to knowledge that already exists.
---

# Amend a Knowz item

1. Find the item: use the ID if the user gave one, otherwise `search_knowledge` and confirm the right match with the user. Read it with `get_knowledge_item` before editing.
2. Write the instruction as the delta only (for example "add a note that this does not apply to the EU region"), not a rewritten full body.
3. Show the user the instruction and target item, and wait for a clear yes.
4. Call `amend_knowledge_async` with the item `id`, the `instruction`, and a fresh GUID `amendRequestId`. It returns immediately; poll `get_amend_request_status` until the status is `completed`.
5. If the status is `staleBase` or `failed`, report it and ask what to do. Never fall back to creating a duplicate item.
6. Never include secrets in an amendment.
