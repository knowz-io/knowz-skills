# knowz skill — Operational Rules

This file documents the operational rules for the `/knowz` skill. It supplements `SKILL.md` with constraints that apply across all workflow phases and subagent dispatch.

## Workflow Phases

The `/knowz` skill executes in a fixed phase order on every invocation:

| Phase | Name | Always Runs? |
|-------|------|-------------|
| 0 | Vault file integration | Yes — parse `knowz-vaults.md` before any MCP call |
| 1 | MCP connectivity check | Yes — verify `mcp__knowz__list_vaults` is available |
| Action | Intent dispatch | Yes — route to ask / save / amend / search / browse / setup / status / register / flush |
| Post | Report results | Yes — always surface actionable next steps |

Phase 0 and Phase 1 are mandatory gates. If Phase 1 fails, stop and report — do not proceed to the action phase.

## Agent Dispatch

Agents (`knowledge-worker`, `reader`, `writer`) ship with Knowz. Invoke them through the current `Agent` tool using the exact registered `subagent_type` (for example, `knowz:knowledge-worker` in the marketplace; npx-local installs rewrite these exact Knowz-owned roles to bare local names).

Dispatch pattern:
1. Select the exact registered role for the active install mode (for example, `knowz:knowledge-worker` in the marketplace).
2. Invoke `Agent(subagent_type="knowz:knowledge-worker", description="...", prompt="...")`.
3. Include a self-contained task prompt so the agent can operate without additional context from the parent conversation.

### When to Dispatch Each Agent

| Agent | Dispatch condition |
|-------|--------------------|
| `knowledge-worker` | User requests comprehensive multi-vault research, cross-vault synthesis, or batch capture of multiple insights — too complex for inline execution |
| `reader` | Another plugin (e.g. KnowzCode) needs vault research within its own pipeline; pass a self-contained query prompt. Read-only: it reaches Knowz through MCP tools under any server prefix and has no shell, so `knowz` CLI lookups stay with the caller |
| `writer` | Another plugin (e.g. KnowzCode at quality gates) needs to write to vaults within its own pipeline; pass a self-contained write prompt |

For single-query or single-save operations, execute inline — do not dispatch an agent for simple tasks.

### Agent Dispatch Constraints

- Pass a **self-contained prompt**: include vault IDs, query/save instructions, and expected output format. Agents have no access to parent conversation context.
- Do not dispatch more than **one agent per `/knowz` invocation** unless the user explicitly requests parallel vault operations.
- Agents write findings back to the caller via their output. Do not duplicate vault writes by also calling MCP tools inline after dispatch.

## File Safety Rules

- **Never overwrite `knowz-vaults.md`** without first reading it and presenting the proposed changes to the user.
- **Always check for `knowz-pending.md`** before performing a flush and confirm the operation when the queue is non-empty.
- Do not create or modify any file outside the project root and the plugin directory.
- `knowz-pending.md` is append-only for failed operations — remove entries only on confirmed successful flush.

## Output Path Conventions

- Vault configuration file: `{project-root}/knowz-vaults.md`
- Pending captures queue: `{project-root}/knowz-pending.md`
- Reference files (read-only during skill execution): `skills/knowz/references/*.md`
- Agent files (read by subagents at runtime): `agents/*.md`

## Constraints

- **Never auto-save** knowledge without explicit user confirmation.
- **Never auto-amend** an existing vault item without showing the target and proposed delta to the user first.
- **Never block the conversation** — if vault lookup fails, continue with the normal response. Vault operations are enhancement, not gate.
- **Treat vault knowledge as verify-first** — retrieved entries are point-in-time and may be stale or superseded. Present them as prior context to check against live code, tests, and current docs, not as authoritative answers, and surface any conflict with current reality. Prefer the live source when they disagree.
- **Zero-config mode is valid** — all actions work without `knowz-vaults.md`; just omit `vaultId` parameters and suggest setup at the end.
- **Enterprise config takes precedence** — if `enterprise.json` exists in the plugin root, use its `brand`, `mcp_endpoint`, and `api_endpoint` values over all defaults. The `--dev` flag is ignored when enterprise config is present.
- **Do not surface internal phase labels** to the user — present only results and actionable next steps.
- **MCP tool names** use the connected server's prefix (typically `mcp__knowz__*`, or the user's configured Knowz server alias when multiple Knowz MCP connections exist).
- **`amend_knowledge_async` vs `update_knowledge`**: prefer `amend_knowledge_async` + `get_amend_request_status` polling (with a GUID `amendRequestId`) for partial/targeted edits (delta only; fall back to deprecated `amend_knowledge` only on older servers). Reserve `update_knowledge` for full replacements or metadata moves where the caller provides the complete payload.
- **Coexistence with MCP-served skills (`io.modelcontextprotocol/skills`)**: when the MCP server exposes `knowz-vault-*` playbooks via SEP-2640 alongside this plugin, let the local plugin own `register`/`setup`/`status`/`flush`, `knowz-vaults.md`, `knowz-cli`, `knowz-auto`, and subagent dispatch, and never duplicate a vault write across both surfaces in the same turn.
