<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/brand/knowz-wordmark-dark-blue.svg">
  <img src="./assets/brand/knowz-wordmark-light.svg" alt="Knowz" width="240">
</picture>

# Knowz Skills

**Bring team decisions, conventions and operating rules into the tools where you work.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![knowzcode on npm](https://img.shields.io/npm/v/knowzcode?label=knowzcode)](https://www.npmjs.com/package/knowzcode)
[![@knowzai/mcp on npm](https://img.shields.io/npm/v/@knowzai/mcp?label=@knowzai/mcp)](https://www.npmjs.com/package/@knowzai/mcp)

[Quick Start](#quick-start) · [Knowz](#knowz--knowledge-management) · [KnowzCode](#knowzcode--structured-development) · [Which One?](#which-one-do-i-need) · [Support](#privacy--support)

</div>

---

This repository is the public source for two plugins, the marketplace that serves them, and the server-served MCP skills bundle:

- **[Knowz](./knowz/)** — give your AI a persistent, team-wide memory
- **[KnowzCode](./knowzcode/)** — a disciplined development workflow with quality gates and TDD
- **[MCP-Served Skills](./mcp-skills/)** — host-agnostic `io.modelcontextprotocol/skills` (SEP-2640) playbooks and manifest for MCP `2026-07-28` ("MCP 2.0") servers

Both plugins are built on the open [Model Context Protocol](https://modelcontextprotocol.io/) (`2024-11-05` through `2026-07-28`), so your knowledge base works with any compatible AI — Claude, ChatGPT, Gemini, Copilot, Cursor, Windsurf, or your own agents:

```mermaid
flowchart LR
    subgraph tools["Your AI tools"]
        direction TB
        CC["Claude Code"]
        CX["Codex · Gemini"]
        OT["Cursor · Copilot · ..."]
    end
    tools <--> MCP["Knowz MCP Server"]
    MCP <--> KB[("Your team's<br/>knowledge base")]
```

One knowledge base. Every AI tool in your workflow.

## Research without project setup

For authorized general research, start with a short topic such as `Knowz App Framework`. Use `knowz search "Knowz App Framework" --research --explain --json` with CLI 0.5.24+ for discovery on the active tenant. In an unbound directory on 0.5.23 use `knowz search "Knowz App Framework" --explain --json`. A profile default can narrow that older search. Follow up with `--vault ID` from a promising hit.

Respect project routes, consent and offline or private settings. Reserve `--configured` for strictly required hybrid scope. Missing setup does not indicate disconnection. Search never authorizes a save.

See the [routing table and verification results](docs/research-defaults.md).

## Local-first coding lookup

Run `knowz hybrid` once in your checkout with CLI 0.5.23+. Choose a vault, cloud fallback or private queries, and optional Claude Code and Codex discovery. Then use `knowz search "retryBudget" --explain`. [Setup, storage, refresh and removal](docs/unified-search.md) explains the private plaintext snapshot, five-minute expiry and live overrides.

## Private keys and secrets

Use [Knowz agent sessions](knowz/skills/knowz-session/SKILL.md) to start with owner guidance and report milestones on an existing item. Reporting needs a compatible CLI and server and stays off until authorized.

Use [Knowz Secrets](knowz/skills/knowz-secrets/SKILL.md) for API keys, licenses and tokens.
New private entries default to the user's managed vault in the selected workspace. Knowz can
decrypt managed values for authorized use. Owner-held vaults remain available. An
[isolated host](knowz/skills/knowz-secrets/references/managed-api.md) can let an agent request
a single write or delivery to a trusted app while keeping the value out of chat and team memory.

## Quick Start

```bash
# 1. Add the marketplace (in Claude Code)
/plugin marketplace add knowz-io/knowz-skills

# 2. Add Knowz to your existing workflow
/plugin install knowz@knowz-skills       # knowledge management

# 3. Get going
/knowz setup                             # connect Knowz and choose this project's vaults
```

**Working in Codex or Claude Code?** [Read the coding agent field guide](./docs/coding-agent-field-guide.md) for a CLI-first setup, a read-only check, optional hooks, and the [new coding and handoff comparison](./docs/decision-lab/README.md). You can keep your existing development process. No separate hook command is required.

New to Knowz? Create an account at https://app.knowz.io/register first. `/knowz setup` uses a connection you already have, whether that is the `knowz` CLI, a claude.ai connector, or an MCP server. If there is none, it has you sign in: to the Knowz server that the plugin declares (run `/mcp`), or to the CLI.

If you also want KnowzCode's structured workflow, use `/plugin install knowzcode@knowz-skills` followed by `/knowzcode:setup` in Claude Code. KnowzCode also installs natively on other hosts:

```bash
codex plugin marketplace add knowz-io/knowz-skills && codex plugin add knowzcode@knowz-skills        # OpenAI Codex
copilot plugin marketplace add knowz-io/knowz-skills && copilot plugin install knowzcode@knowz-skills  # GitHub Copilot CLI
gemini extensions install https://github.com/knowz-io/knowz-skills             # Gemini CLI
agy plugin install ./antigravity/knowz && agy plugin install ./antigravity/knowzcode             # Google Antigravity (from a clone; Marketplace listing pending)
```

Cursor: **Customize → From GitHub Repository →** `knowz-io/knowz-skills`. See the [KnowzCode README](./knowzcode/#quick-start) for details.

OpenBot: copy the read-only `knowz-lookup` skill to `~/.agents/skills/`. It uses the `knowz` CLI when it is signed in and the Knowz app's MCP tools otherwise. See [openbot/README.md](./openbot/README.md).

## Knowz — Knowledge Management

Search, save, and query your knowledge base without leaving your editor. Knowz auto-detects when a conversation is relevant and surfaces the right context — or offers to capture new insights — without being asked.

```bash
/knowz search "error handling convention"
/knowz ask "Summarize the decision records for the migration"
/knowz save "We chose Redis over Memcached for pub/sub support"
/knowz search "authentication patterns"
```

**[Knowz documentation →](./knowz/)**

## Parallel agent reporting

Paste this into a trusted project session with Knowz CLI 0.5.37 or later.

> Set up parallel reporting in this project for Codex and Claude Code. Add the Knowz parallel work section to AGENTS.md and CLAUDE.md, preserving everything else. Show the diff. Skip hooks. For this task I authorize short progress updates to the shared Session or Feature I provide. Start a separate run for each agent. Report what you own, flag changes others need to act on, and check replies before overlapping edits or merges. If the destination is missing, ask me once. Finish with test evidence or a clear handoff.

Give agents the same vault and existing item, with a separate run per agent. Each report or ping returns recent activity. [See the example exchange and setup instructions](knowz/skills/knowz-session/SKILL.md#set-up-parallel-reporting-for-a-project). The project memory wizard below manages a separate section.

## Project memory for coding clients

Knowz plugins never ship default-on hooks. From a trusted project root with Knowz CLI 0.5.17 or later, run the interactive `knowz repo agents` wizard, or use the non-interactive `knowz repo setup --vault ID --agents CLIENTS --participation guide --dry-run` command (rules only; substitute `--participation verify` for opt-in hooks) after reviewing the preview. Compare `knowz repo status --json` against your effective profile (`--profile` > `KNOWZ_PROFILE` > starred default in `knowz profile list`, or `knowz status`) and pass that same selected profile consistently to `knowz vault list` and `knowz repo setup`. In Antigravity, check `agy plugin list --json` and remove or archive any legacy workspace `.agents/plugins/knowz` folder that shadows your global `knowz` plugin. Guidance and optional reminders are separate from tool activity capture. Existing MCP users can skip this setup.

Claude Code, Codex, Gemini CLI, Antigravity and Cursor / Grok Build Agents Window support reminders. Grok Build terminal can verify decisions with the same CLI commands. Review client permissions before starting a new session. Run `knowz repo agents doctor` to check the project.

To pause, trim, or undo hooks and customizations anytime:

- **Instant pause:** Set `"enabled": false` on `"knowz-participation"` in Antigravity `.agents/hooks.json` (works immediately on any CLI version). On CLI `0.5.46+`, setting `KNOWZ_DISABLE_HOOKS=1` in the environment skips participation-hook stdin and project processing when inherited by the client (restart existing clients after setting).
- **Keep rules, remove hooks:** On CLI `0.5.46+`, preview `knowz repo agents remove --agents CLIENTS --hooks-only --dry-run` and apply without `--dry-run`. On any CLI version (including `0.5.17–0.5.45`), switch back to rules-only with `knowz repo setup --vault ID --agents CLIENTS --participation guide --dry-run` (then apply without `--dry-run`).
- **Remove managed participation rules and hooks:** Preview `knowz repo agents remove --agents all --dry-run`, then apply without `--dry-run`. This preserves the repository binding (`.knowz/repo.json`), separately installed parallel-reporting guidance, and the plugin itself.
- **Antigravity plugin toggle:** Disable `knowz` anytime in Antigravity's Customizations / Plugins page or with `agy plugin disable knowz`.

See the [fresh checkout walkthrough](knowz/README.md#try-it-in-a-fresh-checkout) for a read-only test and proof of an authorized save.

### Project search and session handoffs

[Scoped local search](knowz/README.md#coding-lookup-in-claude-code-and-codex) checks both the project and the topic. Use explicit browse mode to list candidates without a topic. For owner briefs, returning to an existing item and optional progress reports, see [Knowz sessions](knowz/skills/knowz-session/SKILL.md). Reporting requires your permission and a CLI that supports it.

### Portable project decisions (opt-in preview)

Share a small rule such as a reporting cutoff across selected Claude Code and Codex checkouts on one machine. The owner reviews the values and recipients before a matching prompt can receive them. Approvals expire after seven days. No hook runs until you configure it. See [setup, correction, export and removal](knowz/skills/knowz-auto/references/portable.md). Requires POSIX and Node 22.13+ with SQLite.

### Optional coding context

Knowz 0.16 adds vault-scoped local, live and hybrid search, reviewed session guidance and a local queue for Markdown memory changes. Each feature is opt-in. The installer leaves hooks disabled. [Set up coding context](knowz/README.md#coding-lookup-in-claude-code-and-codex) or [inspect the coding challenge results](docs/knowz-builders/README.md).

## KnowzCode — Structured Development

Turns chaotic AI coding into a disciplined loop — analyze impact, design specs, build with tests, audit quality, ship — with an approval gate at every step. Scales from quick fixes to complex multi-file features, and works across 6 AI platforms.

```bash
/knowzcode:work "Build user authentication with email and password"
/knowzcode:explore "how is auth currently implemented?"
/knowzcode:relay "Build the approved plan with the other coding agent"
/knowzcode:fix "Fix typo in login button text"
```

**[KnowzCode documentation →](./knowzcode/)**

## Which One Do I Need?

| You want... | Install |
|-------------|---------|
| Your AI to remember team decisions, conventions, and lessons | **Knowz** |
| Disciplined feature development — gates, TDD, session continuity | **KnowzCode** |
| Past decisions available in a native coding workflow | **Knowz** |
| Shared decisions plus the KnowzCode development process | **Both** |

## Learn More

- [Full feature overview](https://github.com/knowz-io/knowz-platform/blob/develop/FEATURES.md)
- [Knowz plugin](./knowz/) · [KnowzCode plugin](./knowzcode/) · [KnowzCode guides](./knowzcode/docs/)
- [knowz.io](https://knowz.io)

## Privacy & Support

- Privacy policy: [PRIVACY.md](./PRIVACY.md) and https://knowz.io/privacy
- Security reports: [SECURITY.md](./SECURITY.md)
- Support: support@knowz.io · Status: https://status.knowz.io

## License

`knowz/` and `knowzcode/` are MIT licensed — see [LICENSE](./LICENSE) and the package directories for details.
