---
name: knowz-vault-amend
description: "Apply targeted server-side edits to existing Knowz vault items using amend_knowledge_async and poll get_amend_request_status to completion. Use when updating, appending to, fixing, or refining an existing knowledge entry without rewriting its entire body."
---

# Knowz Vault Amend

**Protect credentials before continuing.** Never send secret values, private keys, passphrases
or sensitive messages to Knowledge, search, model tools, logs or an offline queue. Route requests
to store or use credentials to the local `knowz-secrets` skill when available. Otherwise direct
the owner to **Secrets** privately. Default new private secrets to managed storage in the intended
workspace and preserve existing custody. Resume only with sanitized text and an authorized
reference. Never expand a reference to plaintext.

Use this playbook whenever the user asks for a **targeted delta** on an existing Knowz knowledge item (fix a typo, append a caveat, add a section, remove outdated details) without replacing the full body.

## When to Use Amend vs Update vs Create

- **Targeted delta on an existing item** → `amend_knowledge_async` + `get_amend_request_status` (this playbook).
- **Complete new body, tag replacement, title rename only, or moving vaults** → `update_knowledge`.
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
