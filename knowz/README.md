<div align="center">

# Knowz

**Your knowledge base, inside your AI assistant.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![@knowzai/mcp on npm](https://img.shields.io/npm/v/@knowzai/mcp?label=@knowzai/mcp)](https://www.npmjs.com/package/@knowzai/mcp)

[Quick Start](#quick-start) · [Commands](#commands) · [Auto-Detection](#auto-detection) · [Works With KnowzCode](#works-with-knowzcode)

</div>

Knowz gives your AI a persistent memory. Every decision your team makes, every convention you establish, every hard-won lesson — captured once, available forever, woven into every conversation automatically.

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

## Auto-Detection

The standout feature. After you opt in by configuring vault routing, Knowz can perform a lightweight read-only vault lookup when you ask about a past decision and weave relevant results into the conversation. When you share an insight worth keeping, Knowz offers to save it.

It's like having a team member with perfect memory sitting alongside you.

---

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
