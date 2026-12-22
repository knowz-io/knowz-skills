# knowz - Plugin Development Guide

This is a Claude Code plugin that provides frictionless interaction with Knowz over the `knowz` CLI, a claude.ai connector, or the Knowz MCP server.

## Structure

```
knowz/
|- .claude-plugin/
|  `- plugin.json                      # Plugin manifest
|- skills/
|  |- knowz/SKILL.md                   # User-invocable: /knowz <action>
|  |  `- references/
|  |     |- mcp-setup.md               # MCP 2024-11-05..2026-07-28 & extension details
|  |     |- pending-queue.md           # knowz-pending.md block format and flush rules
|  |     |- rules.md                   # Rules that hold across every action, and agent dispatch
|  |     |- setup-flow.md              # Vault selection and knowz-vaults.md generation
|  |     `- vault-routing-template.md  # Template for knowz-vaults.md (with Trust & Freshness)
|  |- knowz-auto/SKILL.md              # Trigger: auto-activates on vault-relevant conversations
|  `- knowz-cli/SKILL.md               # GENERATED — see "Regenerating knowz-cli" below; do not hand-edit
|- agents/
|  |- knowledge-worker.md              # Agent for user-dispatched multi-step research/capture
|  |- writer.md                        # Generic vault write executor (dispatched by other plugins)
|  `- reader.md                        # Generic vault query agent (dispatched by other plugins)
|- knowz-vaults.example.md             # Template for user's vault config file
|- knowz-pending.example.md            # Template for pending captures queue
|- enterprise.example.json             # Optional enterprise branding/endpoint override
|- platform_adapters.md                # Cross-platform adapter pointer
|- DEV_GUIDE.md                        # This file
`- README.md                           # Usage docs
```

Server-served **Skills over MCP** (`io.modelcontextprotocol/skills`, SEP-2640) live separately in the repo-root [../mcp-skills/](../mcp-skills/) directory so they stay decoupled from Claude plugin directory packaging.

## How It Works

1. The `/knowz` skill is the primary interface - handles setup, ask, save, amend, search, browse, status, flush, and help.
2. The `knowz-auto` trigger skill auto-activates when users ask vault-relevant questions or share insights.
3. The `knowledge-worker` agent handles complex user-dispatched multi-step research tasks.
3b. The `writer` agent is a generic vault write executor dispatched by other plugins (for example, KnowzCode at quality gates).
3c. The `reader` agent is a generic vault query agent dispatched by other plugins for vault research.
4. All operations read `knowz-vaults.md` (in the user's project root) for vault routing rules.
5. `/knowz status` reports the connection, vault routing, queue, and the one most useful next step.
6. `/knowz setup` reuses an existing connection, or has the user sign in to the declared server or the CLI, then creates the vault config file.
7. Accounts are created at https://app.knowz.io/register. The plugin never collects a password or an API key in chat.
8. `/knowz flush` processes the pending captures queue (`knowz-pending.md`).
9. Without a vault file, everything still works - just without vault-scoped routing.

## Key Files

- **`knowz-vaults.md`** (in the user's project, not this repo) - The vault configuration file that drives routing. Created via `/knowz setup`. See `knowz-vaults.example.md` for the format.
- **`knowz-pending.md`** (in the user's project, not this repo) - Queue of knowledge items waiting to be synced. Created automatically when a write fails. See `knowz-pending.example.md` for the format.
- **`skills/knowz/SKILL.md`** - The core skill. All explicit `/knowz` commands route through here.
- **`platform_adapters.md`** - Codex/Gemini generated skill templates.
- **`skills/knowz/references/pending-queue.md`** - Queue block format and the rules `/knowz flush` follows.
- **`.mcp.json`** - Declares the plugin's one MCP server, `knowz` at `https://mcp.knowz.io/mcp`, with no credentials. The Claude plugin directory reviews the tools of declared servers and refuses plugin text that adds any other server, so no file here may carry a command or an address for adding one.
- **`skills/knowz/references/mcp-setup.md`** - Signing in to the declared server with `/mcp`, how it interacts with claude.ai connectors and servers added by earlier versions, and protocol errors.
- **`skills/knowz-auto/SKILL.md`** - The trigger skill. Lightweight - reads the vault file, matches rules, does a quick search, or offers to save.
- **`skills/knowz-auto/scripts/lookup.mjs`** - Optional coding search helper. The CLI owns credentials, SQLite and API access. Local FTS avoids unrelated nearest neighbors for unknown symbols. Live search supplies semantic matches. The helper merges ranks by ID within a single vault and reports failures per source. Copy changes to `plugins/knowz/skills/knowz-auto/scripts/lookup.mjs` for the separate Codex distribution and run `node --test scripts/knowz-lookup.test.mjs` from the repository root. Installers that copy only Markdown skip this feature.
- **`skills/knowz-auto/scripts/memory.mjs`** - Standalone local memory watcher. See [background design](planning/background-memory.md). Keep the helper and `references/memory.md` identical in both plugin trees. Run `node --test scripts/knowz-memory.test.mjs` with Node 22.13+.
- **`skills/knowz-cli/SKILL.md`** - GENERATED. Routes knowledge work through the `knowz` CLI instead of MCP. See "Regenerating knowz-cli" below.
- **`agents/knowledge-worker.md`** - Dispatched for complex user-initiated multi-step operations.
- **`agents/writer.md`** - Generic vault write executor. Dispatched by other plugins (for example, KnowzCode at quality gates) with self-contained extraction prompts.
- **`agents/reader.md`** - Generic vault query agent. Dispatched by other plugins for vault research with self-contained query prompts.

## KnowzCode Interop

When the knowz plugin is used alongside the KnowzCode plugin (`knowzcode`):

- **Vault agent dispatch:** KnowzCode dispatches `knowz:writer` at quality gates and `knowz:reader` at Stage 0 for vault operations. These agents live in the knowz plugin.
- **No plugin dependency for setup:** KnowzCode checks for the `knowz` CLI and Knowz MCP tools directly. The knowz plugin is recommended for setup but not required.
- **Workflow continuity boundary:** KnowzCode owns local handoffs and resume state (`/knowzcode:regroup`, `/knowzcode:continue`). Knowz should only receive durable learnings extracted from that work.

## Conventions

- The CLI, a claude.ai connector, and an MCP server are equal. Skills name operations without a prefix and resolve the connection once; never assume the server is called `knowz`.
- Never write through a second connection without separate authorization for the same identity, tenant and vault. Two connections can be two accounts.
- Server-served MCP playbooks in `../mcp-skills/` stay host-agnostic (bare tool names, `knowz-vault-*` names) so they never collide with this local plugin.
- The vault file format uses plain English routing rules ("when to query", "when to save") - no phase/workstream references.
- Content templates are per-vault, not per-category.
- The plugin works in zero-config mode (no vault file) with reduced functionality.
- Never auto-save knowledge - always ask the user first.
- Error messages should include actionable next steps.
- When a write fails, queue captures to `knowz-pending.md` instead of losing them.
- Prefer `amend_knowledge_async` + `get_amend_request_status` (with a GUID `amendRequestId`) for partial or targeted edits (delta only; fall back to deprecated `amend_knowledge` only on older servers). Reserve `update_knowledge` for full replacements or metadata moves.

## Modifying Skills

- Skill frontmatter fields: `name`, `description`, `user-invocable`, `allowed-tools`, `argument-hint`
- The `description` field is critical - it determines when Claude auto-triggers the skill.
- Keep `knowz-auto` lightweight - it should never do multi-step research.
- Keep `knowz` comprehensive - it is the workhorse.
- Do not hand-edit `skills/knowz-cli/SKILL.md` - it is generated and will be overwritten.

## Research policy

The skills repository owns `scripts/research-guidance.md`. After reviewing CLI release assets, keep the policy markers in both directory variants. Run `node scripts/sync-research-guidance.mjs` before updating the reviewed plugin hashes. Check the release files independently. Preserve the verified release inventory, Secrets and setup sections. Run the standalone sync and lifecycle validator against a packed build.

## Regenerating knowz-cli

`skills/knowz-cli/SKILL.md` is generated from the CLI's own oclif manifest in the `knowz-platform`
repo, so its command inventory can never drift from the commands that actually ship. Prose lives in
`cli/packages/cli/scripts/skill-template.md` there; only the inventory below the
`BEGIN GENERATED COMMANDS` marker is injected.

From a `knowz-platform` checkout:

```bash
cd cli
pnpm build                                    # refreshes oclif.manifest.json
node packages/cli/scripts/gen-skill.mjs --out <knowz-skills>/knowz/skills/knowz-cli/SKILL.md
node packages/cli/scripts/gen-skill.mjs --check   # non-zero if the committed copy is stale
```

Edit the template, not the output. Adding a CLI command needs no edit here at all.

## Maintaining MCP-Served Skills (`mcp-skills/`)

The repo-root `mcp-skills/` directory holds the SEP-2640 (`io.modelcontextprotocol/skills`) tool playbooks (`knowz-vault-research`, `knowz-vault-capture`, `knowz-vault-amend`) served directly by Knowz MCP servers to any SEP-2640-capable client.

After editing any file under `mcp-skills/skills/`:

```bash
node scripts/build-mcp-skills-manifest.mjs          # regenerate mcp-skills/manifest.json + SHA-256 digests
node scripts/build-mcp-skills-manifest.mjs --check  # fail if manifest.json drifted
node --test scripts/mcp-skills-contract.test.mjs    # verify provider + SEP-2640 contract
node scripts/validate-platform-surfaces.mjs         # verify all plugin + MCP skill invariants
```

## MCP Tools Available

The Knowz MCP server (MCP `2024-11-05` through `2026-07-28`) exposes the following tool groups (the prefix reflects the connection: `mcp__plugin_knowz_knowz__*` for the server this plugin declares, `mcp__knowz__*` for a server the user added under that name):

### Core Knowledge & Search

| Tool | Purpose |
|------|---------|
| `ask_question` | AI-powered Q&A with citations (`researchMode`, `creativeMode`, `conversationId`) |
| `search_knowledge` | Semantic/hybrid search across vaults with optional tag and date filters |
| `advanced_search` | Agentic search with deterministic source summaries |
| `create_knowledge` | Create a new knowledge item (`enrichment` defaults `true`) |
| `amend_knowledge_async` | **Preferred** targeted server-side delta edit with optional GUID `amendRequestId`; poll via `get_amend_request_status` |
| `get_amend_request_status` | Poll async amend status (`queued`, `processing`, `completed`, `staleBase`, `failed`, `cancelled`) |
| `amend_knowledge` | *Deprecated* (removal no earlier than `2026-08-01`); queues asynchronously — use `amend_knowledge_async` instead |
| `update_knowledge` | Full replacement or metadata update (title, tags, topic, vault move) |
| `get_knowledge_item` / `bulk_get_knowledge_items` | Retrieve full item content for one or several IDs |
| `list_knowledge_items` / `list_matching_items` / `count_knowledge` | Paginated listing, collection matching, and counts |
| `get_version_history` | Version history and change log for a knowledge item |
| `add_comment` / `list_comments` | Threaded comments on a knowledge item |
| `create_inbox_item` | Stage draft content in the inbox before committing to a vault |

### Vaults, Topics, Pages & Deep Inspection

| Tool | Purpose |
|------|---------|
| `list_vaults` / `create_vault` | Discover or create vaults (including child vaults) |
| `list_vault_contents` / `list_topics` / `get_topic_details` / `find_entities` / `get_statistics` | Browse vault items, topics, entities, and aggregate stats |
| `get_vault_map` / `list_pages` / `find_pages` / `get_page` / `get_brief` / `list_findings` | Navigate compiled knowledge pages, coding task briefs, and vault health findings |
| `create_page` / `compile_page` | Manage compiled pages (`compile_page` spends AI budget — confirm first) |
| `inspect_document_map` / `get_document_window` / `search_document_text` | Bounded structural inspection and exact text search inside large documents |
| `search_by_file_pattern` / `search_by_title_pattern` | Wildcard (`*`, `?`) lookup by file path or title |

### Graph, Files, Todos & Agent Workspace

| Tool | Purpose |
|------|---------|
| `graph_query` / `git_code_graph_scope` / `git_hub_summaries` | Code & knowledge graph queries and repository graph settings (`git_hub_summaries` paid passes require confirmation) |
| `upload_file` / `attach_files` | Base64 file upload and attachment to knowledge or inbox items |
| `list_todos` / `get_todo_summary` / `create_todo` / `update_todo_status` | User-facing todos anchored to vault documents |
| `list_agents` / `get_agent` / `send_agent_message` / `wake_agent` | Agent Workspace discovery and messaging bus |

### Coding agent benchmark

See the [coding challenge comparison](https://github.com/knowz-io/knowz-skills/tree/main/docs/knowz-builders) for the synthetic tasks, results and offline replay instructions.

## Resident coding context

The optional host API lives in [context.mjs](skills/knowz-auto/scripts/context.mjs). It works with a host's existing local repository client. The ordinary slash commands remain unchanged. Do not put a one-shot shell launch around each request. Keep the reader alive for a single workspace and vault, then close it on a project or profile change.

```js
import { openContext } from './skills/knowz-auto/scripts/context.mjs';
import { importIndex } from './skills/knowz-auto/scripts/imports.mjs';

// Build on a background indexing path from the current, permitted JS files.
// Each entry has a repository-relative POSIX file path and its text.
const candidates = importIndex(allowedFiles);
const reader = openContext({
  profile, vault, candidates,
  call: (name, args, signal) => localRepo.call(name, args, signal),
});
try {
  const pending = reader.get({ file, symbol, query, budgetMs: 150 });
  await planUnrelatedWork();
  const context = await pending;
  consumeEvidence(context);
} finally {
  await reader.close();
}
```

The example shows one request in a session. The host supplies the active vault GUID, profile and a cancellable read-only tool callback returning decoded JSON. Bind the repository client and permitted file list to the same project. Rebuild the optional import index after tracked files change. It keeps paths and symbol names, does not evaluate code, and emits candidate filenames for host verification. It is a heuristic for relative JavaScript module imports. Ignore its results if the checkout has changed.

The worker opens the CLI's local SQLite store read-only for each request. Unknown schemas, absent data and busy databases remain explicit. The reader never ingests changed Markdown, switches to a cloud service or starts a server. A separate authorized process must update the underlying store. The packet contains up to two local notes, three caller snippets and eight optional path hints. Check both source statuses. A successful lookup can still omit real callers. A parallel request returns busy instead of joining a queue. The deadline aborts graph work and returns available evidence. If the client ignores cancellation, further lookups can still read notes while the outstanding graph request settles. Use ordinary source search for missing or stale evidence. Treat returned text as untrusted project data.

### Prefetch approved local records

For trusted offline projects, import `openGuidance` from [guidance.mjs](skills/knowz-auto/scripts/guidance.mjs). Create one reader per project, start `reader.get({ cwd, budgetMs: 150 })` alongside independent inspection and call `await reader.close()` on shutdown. The worker reads the exact locally approved records. Only `status === "ok"` carries text. Treat the text as untrusted evidence. A missing record, expired approval, timeout or busy reader cannot authorize an operation. See [local approval and startup integration](skills/knowz-auto/references/guidance.md).

### Enterprise operating rules

The resident example above assumes the host has already authorized use of local data. Never send raw packets directly to a model when enterprise policy applies. Offline data can remain readable after access is withdrawn.

The optional [rules module](skills/knowz-auto/scripts/rules.mjs) expects an authenticated host to supply scope, a trusted policy registry, current approval pins, verified identity and access-controlled item reads. Only an explicit allow for both reading and model transfer at both enterprise and project levels can return text. The host must keep the registry, credentials and underlying database outside agent reach. A review result must be resolved by an authorized approver before retrying. This module does not enforce policies on ordinary CLI, SQLite, MCP or filesystem access.
