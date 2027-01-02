# Knowz for Antigravity

The knowledge stays. The model doesn't.

Knowz is an AI knowledge-management platform: the context layer you own. This plugin connects Antigravity to your Knowz vaults through the hosted Knowz MCP server, so any agent session can search, ask, and save to the knowledge you already keep, and the same knowledge follows you to any other model or tool.

## What you get

- **MCP server:** `https://mcp.knowz.io/mcp` (Streamable HTTP, MCP revisions `2024-11-05` through `2026-07-28`). You sign in with your browser the first time it connects (OAuth 2.1 with PKCE and dynamic client registration). No API key to paste, nothing stored in the plugin.
- **Skills** (all read or user-confirmed):
  - `knowz-setup` checks connectivity and offers optional per-project guidance and verification with Knowz CLI 0.5.17+
  - `knowz-search`: semantic search across your vaults
  - `knowz-ask`: grounded Q&A with sources
  - `knowz-browse`: explore vaults, topics, and recent items
  - `knowz-session` prepares owner briefs and opt-in progress reports on existing items
  - `knowz-secrets` guides private storage and authorized one-use handoffs outside Knowledge
  - `knowz-save`: capture a decision or learning after you approve the exact entry
  - `knowz-amend`: apply a targeted edit to an existing item after you approve it

## Protocol & SEP-2640 coexistence

- The hosted MCP endpoint speaks MCP `2024-11-05` through `2026-07-28` over Streamable HTTP (no SSE stream; HTTP `405` on `GET /mcp` is expected). Under `2026-07-28`, `tools/list` is cacheable for up to 5 minutes and each request authenticates independently.
- If the connected server also exposes SEP-2640 MCP-served skills (`io.modelcontextprotocol/skills`, named `knowz-vault-*`), they coexist cleanly with these local `knowz-*` skills — never duplicate vault writes across both.
- Protocol troubleshooting: JSON-RPC `-32022` indicates an unsupported MCP protocol revision; `-32020` indicates a proxy stripping `Mcp-Method` / `Mcp-Name` headers; `-32601` on `initialize`/`ping` indicates a client sending removed methods under `2026-07-28`.

## Install

```bash
agy plugin install knowz@antigravity-plugins-partners   # once published in the Marketplace
```

Until the Marketplace listing is live you can install from source: clone `https://github.com/knowz-io/knowz-skills` and run `agy plugin install ./antigravity/knowz`.

On first use, Antigravity opens your browser to sign in to Knowz. New to Knowz? Create a free account at https://app.knowz.io/register.

If skills or MCP tools look stale in a repository, check `agy plugin list --json` for a legacy workspace plugin at `.agents/plugins/knowz` shadowing your global `knowz` plugin. Remove or archive the stale workspace copy and reopen the project so the global plugin is active.

## Optional per-project guidance and hooks

Knowz plugins never ship default-on hooks (required by Antigravity Marketplace policy). If you want per-project rules or opt-in verification reminders with Knowz CLI 0.5.17+, run the interactive `knowz repo agents` wizard from a trusted project root, or preview non-interactive `knowz repo setup` with `--dry-run` first:

```bash
# Check the repo binding against your effective CLI profile
# (--profile > KNOWZ_PROFILE > starred default in knowz profile list, or knowz status)
knowz repo status --json
knowz status
knowz profile list
knowz vault list --json

# Rules only (no hooks) — pass the same --profile if overriding the default
knowz repo setup --vault ID --agents antigravity --participation guide --dry-run

# Rules + opt-in verification hooks (.agents/hooks.json "knowz-participation")
knowz repo setup --vault ID --agents antigravity --participation verify --dry-run
```

If `knowz repo status` points to a different profile than your effective profile (`--profile` > `KNOWZ_PROFILE` > starred default in `knowz profile list`, or `knowz status`), reconcile the intended profile and pass that same selected profile consistently to `knowz vault list` and `knowz repo setup` — never substitute another tenant.

## Disabling hooks or the plugin

If hooks or customizations slow things down or get in the way, you can pause or remove them immediately:

- **Instant pause without deleting config:** Set `"enabled": false` on `"knowz-participation"` in `.agents/hooks.json` (works immediately on any CLI version). On CLI `0.5.46+`, setting `KNOWZ_DISABLE_HOOKS=1` in your environment skips participation-hook stdin and project processing when inherited by the client (restart existing clients after setting).
- **Remove hooks while keeping project rules:** On CLI `0.5.46+`, preview `knowz repo agents remove --agents antigravity --hooks-only --dry-run` and apply without `--dry-run`. On any CLI version (including `0.5.17–0.5.45`), switch back to rules-only with `knowz repo setup --vault ID --agents antigravity --participation guide --dry-run` (then apply without `--dry-run`).
- **Remove managed participation rules and hooks:** Preview `knowz repo agents remove --agents antigravity --dry-run` (or `--agents all --dry-run`), then apply without `--dry-run`. This preserves the repository binding (`.knowz/repo.json`), separately installed parallel-reporting guidance, and the plugin itself.
- **Disable the Antigravity plugin anytime:** Toggle `knowz` off on Antigravity's **Customizations / Plugins** page or run `agy plugin disable knowz` (re-enable anytime with `agy plugin enable knowz`).

## Privacy and behavior

- The plugin never ships default-on hooks, binaries, or background behavior. It reads or writes your vaults only when you ask, and writes are shown to you for approval first.
- Knowledge you save is stored in your Knowz account. See https://knowz.io/privacy.
- It never overrides your local rules or customizations.

## Support

support@knowz.io, https://knowz.io, status at https://status.knowz.io.

Looking for the structured TDD workflow? That is a separate plugin: `knowzcode`.
