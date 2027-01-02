---
name: knowz-vault-amend
description: "Apply targeted server-side edits, title-only bulk renames, and multi-item consolidations on existing Knowz vault items using amend_knowledge_async, bulk_rename_knowledge, and consolidate_knowledge_items. Use when patching, bulk-renaming titles, or consolidating existing knowledge entries safely."
---

# Knowz Vault Amend

**Protect credentials before continuing.** Never send secret values, private keys, passphrases
or sensitive messages to Knowledge, search, model tools, logs or an offline queue. Route requests
to store or use credentials to the local `knowz-secrets` skill when available. Otherwise direct
the owner to **Secrets** privately. Default new private secrets to managed storage in the intended
workspace and preserve existing custody. Resume only with sanitized text and an authorized
reference. Never expand a reference to plaintext.

Use this playbook whenever the user asks for a **targeted delta** on an existing Knowz knowledge item (fix a typo, append a caveat, add a section, remove outdated details), a **title-only bulk rename** across multiple items, or a **multi-item consolidation** into a canonical entry.

## When to Use Amend vs Bulk Rename vs Consolidate vs Update vs Create

- **Targeted delta on one existing item** → `amend_knowledge_async` + `get_amend_request_status` (Workflow below).
- **Title-only rename across multiple items (up to 250/call, paginated for 251–1,000+)** → `bulk_rename_knowledge` with `dryRun: true` preview first (Title-Only Bulk Rename Workflow below); prefer over looping `update_knowledge`.
- **Merge multiple items into one canonical item (2–250/call; chained batches for 251–1,000+)** → `preview_consolidation` → `consolidate_knowledge_items` → `get_consolidation_status` (Multi-Item Consolidation Workflow below).
- **Complete new body, tag replacement, single-item title rename, or moving vaults** → `update_knowledge`.
- **Target item does not exist** → stop and offer `create_knowledge` (`knowz-vault-capture`); never silently fall through from amend to create.

## Workflow

### 1. Resolve and Verify the Target Item

1. If the user gave a knowledge item ID, call `get_knowledge_item(id)` to confirm it exists and inspect its title and vault.
2. Otherwise, scope to the matching vault (from `knowz-vaults.md` or `list_vaults`) and call `search_knowledge(query: subject, vaultId, limit: 5)`:
   - **One clear match:** proceed.
   - **Multiple plausible matches:** present the top 3 titles + snippets and ask the user to choose.
   - **Zero matches:** report that no existing item matched and offer to create a new entry instead. Stop.

### 2. Confirm the Exact Delta

Never auto-amend. Show the user:
- Target vault and existing title (plus item ID)
- The exact natural-language edit instruction / delta

Proceed only on explicit user confirmation.

### 3. Submit via `amend_knowledge_async`

Read `references/async-amend.md` for full status transitions, idempotency rules, and legacy server fallback.

1. Generate a GUID `amendRequestId` (client idempotency key) before submitting so retries deduplicate safely on `(tenant, amendRequestId)`.
2. Call `amend_knowledge_async(id: knowledgeId, instruction: deltaInstruction, amendRequestId)`.
   - Send **only** the natural-language delta instruction — never re-send the full prior body.
   - Only if the connected server does not expose `amend_knowledge_async` (older self-hosted builds), fall back to the deprecated `amend_knowledge(id, instruction)` tool.
3. Capture the returned `amendRequestId` (and `knowledgeId`).

### 4. Poll `get_amend_request_status` to a Terminal State

The Knowz MCP server executes amends asynchronously via background workers and does **not** use the optional `io.modelcontextprotocol/tasks` extension — do not wait for MCP task notifications.

1. Poll `get_amend_request_status(amendRequestId, knowledgeId)` with brief backoff until `status` leaves `queued` / `processing`.
2. Handle every terminal state explicitly:
   - **`completed`:** Report success with item title, vault, short summary of the applied delta, and resulting status.
   - **`staleBase`:** The item changed concurrently while the amend was queued. Re-read via `get_knowledge_item(id)`, verify whether the delta still applies, and ask the user before submitting a fresh `amendRequestId`.
   - **`failed` / `cancelled`:** Surface `lastError` clearly. Do not silently retry with a new key and never fall through to `create_knowledge`. If a local Knowz plugin is installed and the failure was transient, defer offline queueing to that local tooling.

## Title-Only Bulk Rename Workflow

Prefer `bulk_rename_knowledge` over calling `update_knowledge` in a loop whenever renaming titles across multiple items (up to 250 items per call, paginated for 251–1,000+). It updates titles atomically with full audit history and plain search index refresh, with zero AI content reprocessing or LLM diff overhead.

1. **Always preview with `dryRun: true` first:** call `bulk_rename_knowledge` with `dryRun: true` and inspect `totalMatchingCount`, `hasMore`, `wouldRenameCount`, and any blocked or unchanged items. Confirm the scope, pattern, and mode (`FindReplace`, `Prefix`, `Suffix`, `Explicit`) with the user before calling with `dryRun: false`.
2. **Paginate deterministically when `hasMore: true` (>250 matching items):** for `FindReplace`, `Prefix`, or `Suffix` matching by `titlePattern`, applying a rename can change which items still match the pattern. Collect all matching IDs up front before mutating — via `bulk_rename_knowledge` (`dryRun: true`, required `mode` plus its transform field, `titlePattern`, `vaultId`, `limit: 250`, `offset: 0, 250, 500, ...`), or via `search_by_title_pattern` when the connected server exposes `vaultId`, `offset`, and `limit` up to 250 — then pass deterministic `knowledgeIds` slices of at most 250 to `bulk_rename_knowledge` with `dryRun: false`.
3. **Never target protected items:** do not use `bulk_rename_knowledge` on protected, encrypted, sealed, git-synced, or linked items — the server blocks them cleanly with reason codes. Report renamed, unchanged, and blocked items (including reason codes) clearly.

## Multi-Item Consolidation Workflow

A single consolidation supports 2–250 source items: call `preview_consolidation`, confirm with the user, call `consolidate_knowledge_items`, and poll `get_consolidation_status` until it reaches a terminal state. Choose `StructuredMerge` for instant deterministic verbatim merging without AI cost, or `AiSynthesized` for unified AI synthesis.

For 251–1,000+ items matching a title pattern (for example, consolidating all items matching a title prefix or keyword):

1. **Enumerate matching IDs:** call `search_by_title_pattern` (`pattern`, `vaultId`, `limit: 250`, `offset: 0, 250, 500, ...`) when the connected server exposes `offset` and `vaultId`; otherwise paginate `list_knowledge_items` (`titlePattern`, `page`, `pageSize: 100`) and filter returned items to the target vault client-side (or run on a vault-sandboxed connection) until all matching IDs are collected.
2. **Preview and confirm:** call `preview_consolidation` on each ≤250-item slice (or summarize the total count and batch plan) and obtain explicit user confirmation if the merge is irreversible or high-impact.
3. **Consolidate in ≤250-item batches:** call `consolidate_knowledge_items` per ≤250-item slice (`StructuredMerge` or `AiSynthesized`) and poll `get_consolidation_status` to completion for each batch. If the final slice has only 1 remaining item (for example, 251 or 501 total items), do not consolidate a single item alone — carry it directly into the final canonical pass.
4. **Final canonical pass:** run one final consolidation across the intermediate consolidated items (plus any carried-over single item) to produce a single canonical item — redirect chains resolve transparently to the final canonical item.
