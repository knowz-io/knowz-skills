---
name: knowz-amend
description: >-
  Apply targeted edits, title-only bulk renames, or multi-item consolidations on existing Knowz vault items without retyping full entries. Use when describing a delta, bulk-renaming titles across many items, or consolidating multiple items into one canonical entry.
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

## Title-Only Bulk Rename

For renaming titles across multiple items (up to 250 per call, paginated for 251–1,000+), prefer `bulk_rename_knowledge` (or `knowz knowledge:bulk-rename` CLI) instead of calling `update_knowledge` in a loop — it updates titles atomically with full audit history and plain search index refresh, with zero AI content reprocessing or LLM diff overhead.

1. Always call `bulk_rename_knowledge` with `dryRun: true` first to preview matched items (`totalMatchingCount`, `hasMore`, `wouldRenameCount`, and blocked or unchanged items) and confirm scope, pattern, and mode (`FindReplace`, `Prefix`, `Suffix`, `Explicit`) with the user before calling with `dryRun: false`.
2. When `hasMore: true` (>250 matching items), for `FindReplace`, `Prefix`, or `Suffix` by `titlePattern`, applied renames can change which items still match. Collect all matching IDs up front before mutating — via `bulk_rename_knowledge(dryRun: true, mode, titlePattern, vaultId, limit: 250, offset: 0, 250, ...)` (supplying the mode's transform field) or direct `search_by_title_pattern` where `offset`/`vaultId` are exposed (note hosted MCP proxy `search_by_title_pattern` caps at 100 without `offset`/`vaultId`) — then pass deterministic `knowledgeIds` slices of ≤250 with `dryRun: false`.
3. Never target protected, encrypted, sealed, git-synced, or linked items (the server blocks them cleanly with reason codes).

## Multi-Item Consolidation

A single consolidation supports 2–250 source items: call `preview_consolidation`, confirm with the user, call `consolidate_knowledge_items`, and poll `get_consolidation_status` until terminal. Choose `StructuredMerge` for instant deterministic verbatim merging without AI cost, or `AiSynthesized` for unified AI synthesis.

For 251–1,000+ items matching a title pattern (for example, consolidating all items named `xyz`):

1. Enumerate matching IDs up front: use `search_by_title_pattern` when `offset`/`vaultId` are exposed (e.g., `knowz knowledge:title-pattern` CLI, up to 250/page); on hosted MCP proxy connections (where `search_by_title_pattern` caps at 100 without `offset`/`vaultId`), paginate `list_knowledge_items(titlePattern, page, pageSize: 100)` and filter returned items to the target vault client-side (or run on a vault-sandboxed MCP connection).
2. Run `preview_consolidation` on each ≤250-item slice (or summarize the total count and batch plan) and get confirmation if irreversible or high-impact.
3. Consolidate in ≤250-item batches (`StructuredMerge` or `AiSynthesized`) and poll `get_consolidation_status` to completion for each batch (if a remainder slice has only 1 item, carry it directly into step 4 rather than consolidating a singleton).
4. Run one final consolidation across the intermediate consolidated items (plus any carried-over single item) to produce a single canonical item — redirect chains resolve transparently to the final canonical item.
