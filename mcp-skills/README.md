# Knowz MCP-Served Skills (`io.modelcontextprotocol/skills`)

This directory is the canonical source for Knowz **Skills over MCP** — packaged for the MCP Skills extension (`io.modelcontextprotocol/skills`, SEP-2640) and MCP protocol `2026-07-28` ("MCP 2.0").

## Why This Exists (and How It Splits From the Local Plugin)

Connecting an AI client to `https://mcp.knowz.io/mcp` (or local `knowz mcp serve`) exposes ~50 raw tools. Without workflow playbooks, models frequently pick deprecated or overly destructive tools (`update_knowledge` instead of `amend_knowledge_async`), skip pre-create deduplication, write terse unsearchable notes, or treat point-in-time vault entries as live fact.

Shipping **tool-usage playbooks** directly over the MCP connection gives every SEP-2640-capable client (Claude Desktop, Claude Code, Goose, VS Code, etc.) the operational manual automatically on connect — with progressive disclosure and zero separate plugin install.

### Deliberate Split of Responsibilities

| Responsibility | MCP-Served Skills (`mcp-skills/`) | Local Plugin (`knowz/` & `plugins/knowz/`) |
|---|---|---|
| Tool-usage playbooks (search, Q&A, compiled pages, dedup + self-contained capture, `amend_knowledge_async` polling, verify-first safety) | **Primary** (host-agnostic, bare tool names, ships with the MCP server) | Fallback for clients without SEP-2640 support |
| Onboarding & bootstrap (`/knowz register`, `/knowz setup`, MCP error diagnostics) | — (chicken-and-egg before connection) | **Primary** |
| Local/offline workflows (`knowz-cli`, `knowz-vaults.md`, `knowz-pending.md` + `/knowz flush`, hooks) | Defers when present | **Primary** |
| Custom subagents (`knowz:reader`, `knowz:writer`, `knowz:knowledge-worker`) & KnowzCode interop | — (SEP-2640 serves skill resources, not host subagent manifests) | **Primary** |
| Passive auto-triggering (`knowz-auto`) | — (remote skills are trust-gated by hosts) | **Primary** |

### Collision-Free Naming

MCP-served skills intentionally use `knowz-vault-*` names so they never collide with Claude Code plugin skills (`knowz`, `knowz-auto`, `knowz-cli`) or Codex plugin skills (`knowz-ask`, `knowz-save`, `knowz-amend`, `knowz-search`, `knowz-browse`, etc.) when both are active in the same host:

| Skill | Entry URI | Supporting Resources |
|---|---|---|
| `knowz-vault-research` | `skill://knowz-vault-research/SKILL.md` | `skill://knowz-vault-research/references/tool-selection.md` |
| `knowz-vault-capture` | `skill://knowz-vault-capture/SKILL.md` | `skill://knowz-vault-capture/references/content-templates.md` |
| `knowz-vault-amend` | `skill://knowz-vault-amend/SKILL.md` | `skill://knowz-vault-amend/references/async-amend.md` |

## Regenerating & Validating the Manifest

`mcp-skills/manifest.json` contains the complete SEP-2640 skill catalog, parsed YAML frontmatter, `skill://` resource URIs, byte sizes, SHA-256 digests (`sha256:<hex>`), and `2026-07-28` caching metadata (`ttlMs: 300000`, `cacheScope: "private"`).

```bash
# Rebuild manifest.json after editing any skill or reference file
node scripts/build-mcp-skills-manifest.mjs

# Verify committed manifest.json matches source files byte-for-byte
node scripts/build-mcp-skills-manifest.mjs --check

# Run SEP-2640 provider & contract tests
node --test scripts/mcp-skills-contract.test.mjs
```

## Server Integration (`knowz-platform` / `knowz mcp serve`)

The zero-dependency reference provider at [scripts/lib/mcp-skills-provider.mjs](../scripts/lib/mcp-skills-provider.mjs) implements:

- `getServerCapabilities()` — advertises `resources: {}` and `extensions["io.modelcontextprotocol/skills"]: { directoryRead: true }`.
- `handleSkillsList({ cursor, limit, protocolVersion })` — serves paginated `skills/list` with `resultType: "complete"` (on `2026-07-28`), `ttlMs`, and `cacheScope`.
- `handleSkillsGet({ uri, protocolVersion })` — serves `skills/get` by entry URI.
- `handleResourceRead({ uri, protocolVersion })` — serves `resources/read` with path-traversal protection and strict SHA-256 + byte-size verification against `manifest.json`.
- `handleResourceDirectoryRead({ uri, protocolVersion })` — serves optional `resources/directory/read` for skill subdirectories.

### Optional Tenant-Dynamic Vault Context

Servers may additionally expose an unlisted or tenant-scoped dynamic resource (using SEP-2640 `"digest": "dynamic"` and `cacheScope: "private"`) summarizing the authenticated user's vaults and descriptions so non-workspace clients (e.g., Claude Desktop / Chat) get vault routing without needing a local `knowz-vaults.md`.
