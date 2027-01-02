---
name: knowz-vault-capture
description: "Save durable decisions, conventions, patterns, workarounds, and technical learnings to Knowz vaults with pre-create deduplication, self-contained formatting, and explicit user confirmation. Use when creating new knowledge items, staging inbox drafts, managing personal follow-ups, adding comments, or attaching files via Knowz MCP tools."
---

# Knowz Vault Capture

**Protect credentials before continuing.** Never send secret values, private keys, passphrases
or sensitive messages to Knowledge, search, model tools, logs or an offline queue. Route requests
to store or use credentials to the local `knowz-secrets` skill when available. Otherwise direct
the owner to **Secrets** privately. Default new private secrets to managed storage in the intended
workspace and preserve existing custody. Resume only with sanitized text and an authorized
reference. Never expand a reference to plaintext.

Use this playbook whenever capturing new durable knowledge into Knowz so entries remain searchable, deduplicated, and high-signal months later.

## Core Safety Rules

1. **Never auto-save.** Always summarize the proposed title, target vault, and key content, and get explicit user confirmation before writing.
2. **Never use `create_knowledge` for a targeted edit to an existing item.** If the item already exists and the user describes a delta, use the `knowz-vault-amend` playbook (`amend_knowledge_async`) instead.
3. **Never dump transient session handoffs or raw chat logs into a vault.** Capture only durable decisions, conventions, patterns, workarounds, security/performance findings, or verified facts.
4. **Coexistence:** If a local Knowz plugin or CLI is installed and an MCP write fails transiently, defer offline queueing and local replay to that local tooling.

## Workflow

### 1. Choose the Right Write Primitive

- **Durable vault entry (new):** `create_knowledge` (default `knowledgeType: "Note"`, `enrichment: true`; set `enrichment: false` only for bulk/low-cost ingest when the user asks to skip AI summarization and entity extraction).
- **Unvetted draft / staging item:** `create_inbox_item` when content should be reviewed before entering a vault.
- **Private personal follow-up** — Use `get_attention_summary` and `list_follow_ups` to see what is due. With approval, schedule a dated check on an existing ordinary item with `create_follow_up` or record the outcome with `check_follow_up` and `by` set to the agent name. Keep `lookFor` and check notes private, free of secrets and out of offline queues. Stop here unless the owner also requested a vault write.
- **Shared item discussion** — Use `add_comment` for commentary without rewriting the item. For a separately approved follow-up comment, summarize the evidence and next human action for the vault audience with `includeInParentSearch: false`. Never automatically copy personal follow-up text into a comment.
- **Targeted delta to an existing item:** `amend_knowledge_async` (see `knowz-vault-amend`).
- **Full replacement or metadata move (title/tags/vault):** `update_knowledge` only when overwriting with a complete new payload or changing metadata fields.
- **Binary/file attachment:** `upload_file` (`contentBase64`) followed by `attach_files`.

### Related files

For related files such as one project's logo variants, prefer one knowledge item with multiple attachments. Search the chosen vault for the collection before upload. Propose updating the matching item in place with a stable title, project and asset tags, and a short index of filenames and uses. Keep separate items for different access rules, vaults, or independent lifecycles.

After confirmation, use the existing ID or create the collection once. Inspect current attachment metadata (name, type, size and ID) before downloading only the needed files. Upload only missing files with `upload_file`, then call `attach_files` with `targetType: "knowledge"`, the same `targetId` and batches of up to 100 `fileRecordIds`. Re-read the item to verify the links before retrying any partial failure. Report gaps without creating fallback notes or deleting originals.

### 2. Resolve the Target Vault

1. Check project `knowz-vaults.md` if accessible, or call `list_vaults(includeStats: true)`.
2. Pick the single best matching vault. If multiple vaults fit equally well, ask the user which vault to target.
3. Never write without knowing the target `vaultId` when the tenant has multiple vaults.

### 3. Expand Into Self-Contained Content

Vault items are discovered via semantic search months later, completely outside the current conversation. Never save cryptic one-liners (e.g., `"Fixed timeout with retry"`).

Read `references/content-templates.md` for category classification, title conventions, and the default `[CONTEXT] / [INSIGHT] / [RATIONALE] / [TAGS]` structure. If a project `knowz-vaults.md` defines a per-vault content template, use that template instead.

### 4. Mandatory Pre-Create Dedup Check

Before calling `create_knowledge`:

1. Call `search_knowledge(query: generatedTitle, vaultId: targetVaultId, limit: 3)`.
2. If a substantially similar item already exists, show its title and a brief snippet and offer four explicit choices:
   - **Amend existing item** (preferred for partial additions/corrections → `amend_knowledge_async`)
   - **Create anyway** (new, separate entry → `create_knowledge`)
   - **Replace existing item** (complete rewrite → `update_knowledge`)
   - **Skip** (do not write)
3. Proceed only after the user confirms.

### 5. Execute and Report

Call `create_knowledge(title, content, knowledgeType: "Note", vaultId, tags)` and report:
- Returned knowledge item ID
- Title
- Target vault name
- Applied tags
