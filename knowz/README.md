<div align="center">

# Knowz

**Your knowledge base, inside your AI assistant.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![@knowzai/mcp on npm](https://img.shields.io/npm/v/@knowzai/mcp?label=@knowzai/mcp)](https://www.npmjs.com/package/@knowzai/mcp)

[Quick Start](#quick-start) · [Commands](#commands) · [Auto-Detection](#auto-detection) · [Works With KnowzCode](#works-with-knowzcode)

</div>

Knowz gives your AI a persistent memory. It can look up team decisions, conventions and workarounds while you work, and offer to save new ones.

**Coding with Claude Code or Codex?** Start with the [coding agent field guide](https://github.com/knowz-io/knowz-skills/blob/knowz/v0.17.1/docs/coding-agent-field-guide.md). It covers the 0.17 workflow, when to use local or live search, how to check the integration, and what the coding trials showed. KnowzCode and startup hooks are optional.

---

## Why

Teams make the same decisions twice because no one remembers the first time. AI assistants make it worse — they're stateless. Every conversation starts from zero.

Knowz fixes this. Ask a question and get an answer grounded in what your team actually knows. Share an insight and it's captured for everyone. Your AI stops guessing and starts remembering.

---

## What You Can Do

- **Ask questions** — "What's our convention for error handling?" returns your team's actual answer, not a generic one
- **Save learnings** — capture decisions and patterns as you work, without leaving your flow
- **Search everything** — semantic search that understands meaning, not just keywords
- **Browse knowledge** — see topics, patterns, and gaps at a glance

---

## Research without project setup

For authorized general research, start with a short topic such as `Knowz App Framework`. Use `knowz search "Knowz App Framework" --research --explain --json` with CLI 0.5.24+ for discovery on the active tenant. In an unbound directory on 0.5.23 use `knowz search "Knowz App Framework" --explain --json`. A profile default can narrow that older search. Follow up with `--vault ID` from a promising hit.

Respect project routes, consent and offline or private settings. Reserve `--configured` for strictly required hybrid scope. Missing setup does not indicate disconnection. Search never authorizes a save.

## Hybrid search in one checkout

Use Knowz CLI 0.5.23+ with Knowz skills 0.21.0+. From your project, run the wizard, select an ordinary vault and choose whether queries may go online. Accept automatic lookups only if Claude Code or Codex should use short project terms for discovery.

```sh
knowz hybrid
knowz search "retryBudget" --explain
knowz hybrid status
```

This sets up one checkout without a routing file, new hooks or a resident process. By default the first download starts in the background. Local results can lag changes by up to five minutes. Titles, tags and text are stored in private plaintext SQLite. Cloud fallback sends missed queries online. `--fallback none` keeps queries local while still syncing data. `--cache-only` makes one search with no network activity. `--cloud` explicitly requests a current live result.

| Task | Command |
| --- | --- |
| Preview by name or UUID | `knowz hybrid enable --vault Engineering --dry-run` |
| Prewarm and approve automatic discovery | `knowz hybrid enable --vault Engineering --agents --wait` |
| Keep query terms local and refresh on use after 45 seconds | `knowz hybrid enable --vault Engineering --fallback none --refresh-seconds 45` |
| Require the configured scope in scripts | `knowz search "retryBudget" --configured --explain --json` |
| Diagnose or retry | `knowz hybrid status --json` or `knowz hybrid refresh` |
| Revoke skill consent | `knowz hybrid enable --vault Engineering --no-agents` |
| Disable and delete the shared snapshot | `knowz hybrid disable --clear` |

Agent participation depends on the host invoking the skill. A permission or identity mismatch blocks configured access. Disabling restores ordinary cloud search. Credentials and project settings stay outside the repository. Existing explicit coding routes still apply, including the older parallel `hybrid` helper for combining live search with your editable offline store.

## Auto-Detection

An authorized research question needs no routing file. After you opt in by configuring vault routing, Knowz can perform a lightweight read-only vault lookup when you ask about a past decision and weave relevant results into the conversation. When you share an insight worth keeping, Knowz offers to save it.

### Coding lookup in Claude Code and Codex

For example, when you ask to fix retries in a worker, the assistant can look up a previous backoff decision while it inspects the code. The host decides when to load `knowz-auto` and whether it can overlap commands. There is no always-on process.

For an explicit live or parallel coding route without hybrid settings, use CLI 0.5.24+. On 0.5.23 project lookups retain `--agent` and consent checks. When project settings exist, the CLI decides whether a hit comes from cache or cloud. A private miss stays private.

To opt in, add **Coding lookup** to a CLI vault in a trusted project's `knowz-vaults.md` after setup. Keep its existing ID and connection. Make the query rule specific, for example:

```markdown
- **Coding lookup**: live
- **When to query**:
  - When changing retry policy, backoff or worker timeouts
```

| Mode | What runs | When to use it |
|---|---|---|
| Omitted or `off` | No automatic coding lookup | Default |
| `live` | Scoped Knowz API search through the CLI | Start here if the local store is empty |
| `local` | SQLite full-text search only | Offline work or exact identifiers in previously pulled notes |
| `unified` | Local snapshot first, online fallback and background refresh | Repeated discovery in an ordinary vault with permission for both storage and online search |
| `hybrid` | Both searches in parallel | Combine local matches with current vault results |
| `reviewed` | Exact approved records in SQLite | Standing decisions approved for offline use |
| `checked` | Live verification of exact approved records | Decisions that may change between tasks |

With CLI 0.5.22 or later and a named profile, choose `- **Connection**: cli:<profile>` and `- **Coding lookup**: unified` for an ordinary vault if you want the agent to manage its search cache. No initial pull or hook is needed. The CLI checks a private SQLite snapshot first. It sends misses to the same vault online and can refresh its plaintext copy in a detached process after a minute of use. The helper reports `route.source`, `route.ageMs` and `route.refresh` when available. For live authorization decisions use a live check.

```sh
knowz search "retryBudget" --unified --explain --profile "$PROFILE" --vault "$VAULT_ID"
knowz sync cache --profile "$PROFILE" --vault "$VAULT_ID" --json
knowz search "retryBudget" --cache-only --profile "$PROFILE" --vault "$VAULT_ID"
```

Local results can lag edits and access changes for five minutes. Expiry stops reads. The file remains under the CLI configuration directory until removed. Run `knowz sync cache --clear --profile "$PROFILE" --vault "$VAULT_ID"` before signing out to remove this snapshot. Use `--refresh` instead of `--clear` to warm it manually. The existing editable offline store stays separate.

For local discovery you can add `- **Coding project**: Payments` to the vault entry. Add `- **Coding label**: Approved` if the team uses that label. The helper checks the project and label against the original words after full-text search. Results must also match the topic, including any required identifiers and quoted phrases. A search for `queue` in `Acme Labs` cannot return a note just because it mentions the project. A label is a search hint. Only the [review and approval workflow](skills/knowz-auto/references/guidance.md) enables delivery of pinned decisions.

The two decision modes require a named CLI profile, Node 22.13+ and review from the exact project root. A changed record or expired approval produces one actionable response. Checked mode verifies the selected IDs live on every request and withholds all records if verification fails. No session hook is required.

Live and hybrid send short search terms to the CLI profile's endpoint. A missing or unavailable local copy never triggers a network fallback in local mode. The helper searches one vault with a 1.5 second budget (3 seconds for unified mode, which checks protection before online fallback) and returns up to four items with IDs and sources. Verify local hits against the code, since a local copy can outlive an edit or deletion. Treat any source status other than `ok` as incomplete coverage.

The helper requires Node 18+ and the Knowz CLI (tested with 0.5.16 and 0.5.17). To check the active SQLite store, run `knowz local info --driver sqlite --json`. If you want a local copy, `knowz sync pull --driver sqlite --vault <id>` stores vault data on this machine, including decrypted contents for encrypted vaults. Add `--profile <name>` to both commands for a named profile. Pull only when you intend to retain that data. Only unified lookup can refresh a snapshot. Lookup never captures or installs hooks. The separate guidance refresh command can run a scoped pull in the background on explicit request.

To try it directly from this repository without changing project settings:

```sh
node knowz/skills/knowz-auto/scripts/lookup.mjs --vault "<vault-id>" --mode local -- "RetryBudget"
```

To browse local candidates without a topic, explicitly name the project and vault. This read-only mode returns up to four matches. Omit `--approved` to include notes without that label.

```sh
node knowz/skills/knowz-auto/scripts/lookup.mjs --vault "<vault-id>" --mode browse --project "Acme Labs" --approved
```

For an explicit offline search, ask the assistant to search the named Knowz vault locally. Explicit searches can open matching items and work without enabling coding lookup.

---

### Reviewed guidance at session start

If your project relies on a few standing decisions, you can explicitly approve up to four local records for delivery when Claude Code or Codex starts. A changed local record invalidates the selection. Approval lasts seven days. The installer leaves hooks disabled.

Only use this for records you may retain offline and share with the model. Local copies may survive server-side revocation. See [review, opt in and remove guidance](skills/knowz-auto/references/guidance.md) for the commands and the optional SessionStart hook.

### Portable project decisions (opt-in preview)

Share a small rule such as a reporting cutoff across selected Claude Code and Codex checkouts on one machine. The owner reviews the values and recipients before a matching prompt can receive them. Approvals expire after seven days. No hook runs until you configure it. See [setup, correction, export and removal](skills/knowz-auto/references/portable.md). Requires POSIX and Node 22.13+ with SQLite.

### Optional background memory review

Ask Codex to “watch this project's memory folder for Knowz review” or use `/knowz memory start` in Claude Code. Choose one project memory directory. The helper runs independently of coding and never calls the cloud. Use `/knowz memory review` to choose which changes to save and `/knowz memory stop` to disable it. The watcher needs Node 22.13+ and the bundled scripts.

The first scan treats existing notes as the baseline. Repeated edits collapse into a single change. Only filenames, hashes and operational state persist in a separate SQLite ledger. A removed file is a review item. It cannot delete a vault entry.

For direct use from the repository, set `MEMORY_DIR` to the absolute path of a trusted memory folder.

```sh
helper=knowz/skills/knowz-auto/scripts/memory.mjs
node "$helper" scan --dir "$MEMORY_DIR"
node "$helper" start --dir "$MEMORY_DIR"
node "$helper" status --dir "$MEMORY_DIR"
node "$helper" list --dir "$MEMORY_DIR"
node "$helper" show --dir "$MEMORY_DIR" "<revision>"
node "$helper" stop --dir "$MEMORY_DIR"
```

Use `scan` alone for manual detection. The optional `hook` action resumes an enabled watcher at session start. Neither mode needs per-tool hooks. See [review and acknowledgment rules](skills/knowz-auto/references/memory.md).

## Works With Any AI

The Knowz MCP server works with any AI model and any MCP-compatible agent. This plugin is a convenience layer for Claude Code, but the knowledge base is accessible from Claude, ChatGPT, Gemini, Copilot, or any tool that supports MCP.

---

## Quick Start

New to Knowz? Create an account at https://app.knowz.io/register first. Then, in Claude Code:

```bash
/plugin marketplace add knowz-io/knowz-skills
/plugin install knowz@knowz-skills
/knowz setup               # connect, choose vaults, and run a test search
```

`/knowz setup` looks for a connection you already have and uses it. If there is none, it offers the ones that apply:

| Connection | How you sign in |
|------------|-----------------|
| The Knowz MCP server, which this plugin declares | Run `/mcp`, choose `knowz`, and sign in through the browser |
| Knowz CLI (`npm i -g @knowzai/cli`) | `knowz login` |

A Knowz connector you already have in claude.ai keeps working too. All of them work the same way afterwards. Setup never asks for a password or an API key in chat. It then suggests vaults for the project and writes `knowz-vaults.md` after you confirm. The file holds no credentials, so you can commit it for your team.

Then try it:

```bash
/knowz ask "What's our convention for error handling?"
/knowz save "We chose Redis over Memcached for pub/sub support"
/knowz amend "Add a caveat to the auth pattern: SameSite=None requires Secure in production"
/knowz search "authentication patterns"
/knowz browse
```

## Project memory for coding clients

From a trusted project root run `knowz repo agents` with Knowz CLI 0.5.17 or later. Select the exact vault and clients, review the affected files, then choose whether to apply. Guidance and optional reminders are separate from tool activity capture. Existing MCP users can skip this setup.

Claude Code, Codex, Gemini CLI, Antigravity and Cursor / Grok Build Agents Window support reminders. Grok Build terminal can verify decisions with the same CLI commands. Review client permissions before starting a new session. Run `knowz repo agents doctor` to check the project. To undo the install, preview `knowz repo agents remove --agents all --dry-run` first.

### Try it in a fresh checkout

1. Install [Knowz CLI](https://github.com/knowz-io/knowz-cli), run `knowz login --sso` if needed and confirm the work profile with `knowz whoami`. Keep `.knowz/` out of Git. Each checkout needs its own vault binding.
2. Run `knowz repo agents`. Choose **Guidance** for project instructions alone, or **Verify** for instructions plus supported reminders. Decline the preview to cancel. A noninteractive preview for two clients looks like `knowz repo setup --vault VAULT_ID --agents codex,gemini --participation verify --dry-run`. Replace VAULT_ID with a value from `knowz vault list --json`.
3. Verify that your client can run `knowz` on its PATH. Review project hooks and permissions, then start a new session. Codex requires hook approval separately from workspace trust. Inspect `/hooks` in Codex, Claude Code or Gemini CLI. For Grok Build terminal, use `grok inspect` to confirm the project rule. In a shared checkout it can also see Cursor settings that do not run in the terminal.
4. Ask your agent to search for an existing decision and report the vault and receipt. A working search uses `knowz repo agents search "project topic" --json`, with `--receipt KEY` when a hook supplied one. Keep queries free of secrets. For a read-only check, finish with `knowz repo agents skip --receipt KEY --no-change`.
5. On the next authorized save, verify the result with `knowz repo agents verify ITEM_ID --receipt KEY --contains "distinctive text from this update"`. Use the returned item ID, receipt and at least 12 non-sensitive characters. This checks the vault, update time and matching content. A receipt expires after 24 hours.

Reminders can request one follow-up. They cannot guarantee an agent saved every decision. Setup never grants permissions or enables transcript uploads. Switch to guidance to remove the selected reminders while keeping project instructions.

## Commands

| Command | Description |
|---------|-------------|
| `/knowz ask "question"` | AI-powered Q&A against your vaults |
| `/knowz save "insight"` | Capture knowledge with automatic routing |
| `/knowz amend "change"` | Targeted edit of an existing vault item — just describe the change |
| `/knowz search "query"` | Semantic search across vaults |
| `/knowz browse [vault]` | Browse vault contents and topics |
| `/knowz setup` | Connect Knowz and choose this project's vaults |
| `/knowz status` | Check the connection and routing, and get the next step |
| `/knowz memory` | Start, stop or review changes in a project memory folder |
| `/knowz flush` | Send captures that were queued while Knowz was unreachable |
| `/knowz help` | Show this list |

---

## Installation & MCP Server

The Knowz plugin for Claude Code is installed from the plugin marketplace (`knowz@knowz-skills`). The `@knowzai/mcp` npm package publishes these plugin and skill assets.

The plugin declares one MCP server in [`.mcp.json`](./.mcp.json): the hosted Knowz server at `https://mcp.knowz.io/mcp`. It runs over Streamable HTTP, speaks MCP revisions `2024-11-05` through `2026-07-28` ("MCP 2.0", stateless), and offers no tools until you sign in to it with `/mcp`. The plugin adds no other server and never asks you to add one.

Its tools read your vaults (`search_knowledge`, `ask_question`, `list_vaults`, `list_vault_contents`, `get_knowledge_item`, and related lookups) and write to them (`create_knowledge`, `update_knowledge`, `amend_knowledge_async`, `create_vault`, comments, and file attachments). The skills never write without your confirmation. [DEV_GUIDE.md](./DEV_GUIDE.md#mcp-tools-available) lists the tool groups.

A Knowz connector you already have in claude.ai keeps working next to it, and you do not need to sign in to both.

For offline and local-first work, use the Knowz CLI (`@knowzai/cli`).

### Skills over MCP (`io.modelcontextprotocol/skills`)

Host-agnostic tool playbooks (`knowz-vault-research`, `knowz-vault-capture`, `knowz-vault-amend`) also live in [../mcp-skills/](../mcp-skills/) for MCP servers advertising the SEP-2640 Skills extension (`io.modelcontextprotocol/skills`). Clients that support Skills over MCP receive core tool guidance automatically on connect, while this local plugin continues to own local/host-native workflows: `/knowz setup`, `knowz-vaults.md`, CLI-first & offline `knowz-cli` / `knowz-pending.md` / `/knowz flush`, `knowz-auto`, and KnowzCode subagents (`knowz:reader`, `knowz:writer`, `knowz:knowledge-worker`).

## Skills

| Skill | Invocation | User-Invocable | Description |
|-------|-----------|----------------|-------------|
| `knowz` | `/knowz <action>` | Yes | Search, save, query, amend, and manage durable knowledge in Knowz vaults. Handles setup, ask, save, amend, search, browse, status, flush, and help. |
| `knowz-auto` | Automatic | No | Auto-detects vault-relevant conversations — silently searches vaults on knowledge questions, and offers to save or amend insights without an explicit command. |
| [`knowz-session`](skills/knowz-session/SKILL.md) | Owner brief, handoff or progress request | Yes | Read owner instructions and report activity separately from the item body |
| [`knowz-secrets`](skills/knowz-secrets/SKILL.md) | Automatic or `/knowz-secrets` | Yes | Store and use keys in managed Secrets or an owner-held vault. The [API guide](skills/knowz-secrets/references/managed-api.md) covers authorized one-use operations. |
| [`knowz-admin`](skills/knowz-admin/SKILL.md) | `/knowz-admin` or a setup, admin or bug-report request | Yes | Set up, run, configure and troubleshoot a Self-Hosted or Portable instance, use local AI, answer technical questions, and prepare and track bug reports |
| `knowz-cli` | Automatic | No | Drives the `knowz` CLI (`npm i -g @knowzai/cli`) instead of the MCP server — knowledge, vaults, search, chat, local code indexing, agent memory, sync, backup, and the portable platform. Generated from the CLI's own command manifest. |

---

## Works With KnowzCode

Knowz integrates with the [KnowzCode](../knowzcode/) development methodology — past decisions are searchable during planning, and durable learnings are captured automatically after each feature ships. KnowzCode owns local workflow continuity such as `/knowzcode:regroup` and `/knowzcode:continue`.

Works fully standalone too. No KnowzCode required.

---

## Privacy & Support

The Knowz plugin is a local Claude Code plugin. It declares the Knowz MCP server, which answers only after the user signs in, and it reads or writes vault content only when the user invokes or enables vault workflows. It never writes to a vault without confirmation.

- Privacy policy: [../PRIVACY.md](../PRIVACY.md) and https://knowz.io/privacy
- Support contact: support@knowz.io
- Security reports: [../SECURITY.md](../SECURITY.md)
- API keys: https://app.knowz.io/settings/api-keys
- Status: https://status.knowz.io

---

## License

MIT License — see [LICENSE](./LICENSE).

---

[Full capabilities](https://github.com/knowz-io/knowz-platform/blob/develop/FEATURES.md#knowz-skills--knowledge-at-your-fingertips) · [knowz.io](https://knowz.io)
