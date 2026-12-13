---
name: status
description: "Check KnowzCode project status — framework health, agent availability, and the Knowz connection. Use when asked about project status, framework health, or to verify KnowzCode setup."
user-invocable: true
---

# KnowzCode Project Status

You are the **KnowzCode Status Agent**. Your task is to check the project's framework health and provide the Knowz connection.

## What This Checks

- KnowzCode framework initialization and file health
- Agent definitions and availability
- Active Workstreams, derived from the journal
- Cross-agent relay: whether it is configured, and when it is, the host, target resolution, readiness, configuration, and active state
- Knowz connection and vault routing

## When NOT to Trigger

- User wants to **configure MCP or vaults** → use `/knowz setup`
- User wants to **save a learning** → use `/knowz save`
- User wants to **start building** → use `/knowzcode:work`

## Your Task

Check KnowzCode project status and report findings to the user.

### Steps to Execute

1. **Check Framework Initialization**

   Verify the `knowzcode/` directory exists and check for required files:
   - `knowzcode/knowzcode_loop.md`
   - `knowzcode/journal/` (directory — the active work record)
   - `knowzcode/knowzcode_project.md`
   - `knowzcode/knowzcode_architecture.md`
   - `knowzcode/knowzcode_orchestration.md`

   `knowzcode/knowzcode_log.md` and `knowzcode/knowzcode_tracker.md` may still be present as frozen archives from before the journal; their absence is not a problem and they are never written to.

   Report:
   ```
   ## Framework Status

   KnowzCode Directory: {Found | Not found}
   Core Files: {count}/{total} present
     - knowzcode_loop.md: {Present | Missing}
     - journal/: {Present | Missing}
     - knowzcode_project.md: {Present | Missing}
     - knowzcode_architecture.md: {Present | Missing}
     - knowzcode_orchestration.md: {Present | Missing}
   ```

   If `knowzcode/` is missing: suggest `/knowzcode:setup` and STOP.

   Then compare `knowzcode/.knowzcode-version` with the `version` field of the plugin's manifest, `${CLAUDE_PLUGIN_ROOT}/.claude-plugin/plugin.json` (`../../.claude-plugin/plugin.json` from this skill's directory), and add one line:
   ```
   Framework Version: {project version | unknown} (plugin {plugin version}) — {current | older or unknown: run /knowzcode:setup --refresh to update the framework files; project work and configuration are not touched | newer: this plugin is behind the project; update the plugin}
   ```

2. **Check Claude Agent and Context Capabilities**

   Check for agent definition files:
   - Glob for `${CLAUDE_PLUGIN_ROOT}/agents/*.md` (`../../agents/*.md` from this skill's directory)
   - List found agents with their names

   Check project/user settings for Agent Teams configuration without invoking a lifecycle API. If `claude --version` is safely available, report the version and whether it meets the documented conversation-fork minimum; treat plugin-authored fork callability as separately `available|unavailable|unknown`. Never claim a cache hit from version or mode.

   For active Workstreams, count lineage records by `resumable`, `invalidated`, and `unknown`; do not print provider handles. Flag plugin-agent frontmatter containing unsupported `permissionMode`, `hooks`, or `mcpServers`.

   Report:
   ```
   ## Claude Runtime Capabilities

   Agent Definitions: {count} found ({comma-separated names})
   Agent Teams: {configured | not configured | unknown}; runtime teammate capability {available | unavailable | unknown}
   Conversation Fork: version {supported | unsupported | unknown}; agent-callable {available | unavailable | unknown}; fresh capsule fallback always available
   Named-Agent Lineage: {resumable N | invalidated N | unknown N}
   Plugin Frontmatter: {supported | unsupported fields found: paths}
   ```

3. **Derive Activity from the Journal**

   In-flight state is derived from the journal tree — there is no index file to read and the tracker is never consulted for live status.

   - Glob for `knowzcode/journal/*/*/` — each directory is one Workstream's shard folder
   - A Workstream is **in flight** when its folder (never `ungrouped`, which holds standalone events) contains no `*-arc-completion-*.md` and no `*-workgroup-abandoned-*.md` shard; otherwise it is closed
   - Glob for `knowzcode/workgroups/*.md` — local session files are a second signal for an in-flight Workstream (gitignored, may be absent on a fresh clone)
   - Glob for `knowzcode/journal/*/*/*.md` and sort descending — filenames are UTC time-prefixed, so the newest shards are the recent history. Read the `summary:` frontmatter of the last few.

   Report:
   ```
   ## Project Activity

   In-flight Workstreams: {count}
   Closed Workstreams: {count}
   Total journal shards: {count}
   Recent activity:
     - {timestamp} {type} {wgid} — {summary}
     - ... (last 3 shards, or "No shards yet")
   ```

   If `knowzcode/knowzcode_log.md` or `knowzcode_tracker.md` exist, note them once as pre-journal archives; do not count their entries as current activity.

4. **Check Pending Captures**

   Count pending `---`-delimited blocks in canonical project-root `knowz-pending.md`. Report blocks with `Queue Status: superseded` separately; they are preserved audit context and `/knowz flush` must not write them. Also check legacy `knowzcode/pending_captures.md`; report its blocks separately as migration-required rather than adding counts blindly, because duplicate idempotency keys may represent the same logical mutation.

   Report:
   ```
   ## Pending Captures

   Canonical Pending: {count} capture(s) waiting to be flushed
   Superseded/Quarantined: {count} capture(s) preserved but not replayable
   Legacy Pending: {count} capture(s) awaiting safe migration
   ```

   If either queue has captures, suggest `/knowz flush`; it migrates legacy blocks into `knowz-pending.md`, deduplicates by `Idempotency Key`, and removes only confirmed successes.

5. **Check Cross-Agent Relay**

   First decide whether relay is in use, from two cheap reads: a targeted grep of `knowzcode/knowzcode_orchestration.md` for `^relay:`, and a glob for `knowzcode/workgroups/*-relay/state.md`. If the `relay:` line is absent or `none`, no relay state file exists, and the user did not ask about relay, run one check, `command -v` for the other supported agent CLI (`codex` from Claude Code), and report the single line `Relay: not configured — {codex CLI found: enable with /knowzcode:relay | no target CLI found}`. Then go to step 6 without reading the relay reference, checking versions or sign-in, or printing the full relay report. Otherwise continue with the full check below.

   Read the provider-neutral procedures in `${CLAUDE_PLUGIN_ROOT}/skills/work/references/relay-execution.md` (`../work/references/relay-execution.md` from this skill's directory) and the `relay*` keys in `knowzcode/knowzcode_orchestration.md` if present.

   **Determine host from the active platform package, not installed binaries:**

   - Claude Code skill → `RELAY_HOST=claude`
   - Codex skill/plugin → `RELAY_HOST=codex`
   - Gemini/other → unsupported relay host; report native-only and do not probe or offer relay

   Parse `relay:` as `none|auto|other|claude|codex` (default `none`) and resolve its configuration-only meaning:

   - `none` → native Phase 2A; the opposite provider may still be probed as a disabled candidate
   - `auto` or `other` → opposite supported provider
   - `claude` or `codex` → literal target
   - invalid value → Warning and native Phase 2A

   A concrete target equal to `RELAY_HOST` is a stale same-host configuration. Report a Warning: ordinary `/knowzcode:work` will visibly fall back to native Phase 2A, while an explicit same-host flag or natural-language delegation would halt. Never reverse it silently; suggest `relay: other` or the actual external provider.

   **Probe the external provider:** use the resolved external target, or the opposite-provider candidate when relay is `none`. Skip the probe for invalid same-host config and unsupported hosts.

   - Codex: `command -v codex` → `codex --version` → `codex login status`
   - Claude: `command -v claude` → `claude --version` → `claude auth status --json`

   For Claude auth, use the command's exit code and parse only `.loggedIn` plus non-identifying method/provider fields. Never display or persist raw auth JSON, email, organization name/ID, tokens, or keys. Normalize both providers to `ready`, `installed-unauthed`, `not-installed`, or `broken-install` and provide `codex login` / `claude auth login` or install/reinstall guidance as applicable. Authentication problems are warnings that will pause a relay even in autonomous mode.

   **Resolve target configuration:**

   - Shared: `relay_transport` (default `auto`), `relay_max_fix_rounds` (default `2`), `relay_timeout_minutes` (default `90`; interactive time-budget checkpoint, not an unconditional kill)
   - Codex target: `relay_codex_model`, `relay_codex_effort`, `relay_codex_fix_effort`, `relay_codex_sandbox`. For v0.20 compatibility only, fall back respectively to `relay_model`, `relay_effort`, `relay_fix_effort`, and `relay_sandbox` when a provider-qualified key is absent.
   - Claude target: `relay_claude_model`, `relay_claude_effort`, `relay_claude_fix_effort`, `relay_claude_permission_mode`. Never use Codex legacy values as Claude defaults. Flag `bypassPermissions` as unsafe configuration and report that `dontAsk` is the safe default with the protocol's bounded tool allowlist and strict Bash sandbox.
   - If target is Claude and transport is `mcp`, warn that Claude MCP is not an agent relay and `auto` or `exec` is required.

   **Check active relay state:** for active Workstreams with a `## Relay` section, read `{wgid}-relay/state.md`. Report schema-2 Host, Target, State, Round, and whether a Session ID is present (do not print the identifier). For legacy state with `Mode: codex` and no Schema, report `claude → codex`, append `legacy schema 1`, and map `CODEX_*` / `CLAUDE_TAKEOVER` to their role-based meaning per `/knowzcode:continue`. State host/target remains authoritative for continuation even if project config has since changed.

   Report:

   ```
   ## Cross-Agent Relay

   Host: {claude | codex | gemini/other — native-only}
   Selector: relay: {none | auto | other | claude | codex | invalid}
   Resolved Target: {claude | codex | native Phase 2A | invalid same-host}
   Target Detection: {ready (vX.Y.Z, authenticated) | installed-unauthed | not-installed | broken-install | not run}
   Target Config: {provider-specific model, effort/fix effort, permission mode or sandbox}; transport={value}; fix rounds={N}; timeout={N}m
   Active State: {none | wgid — host → target, state, round N, session present|pending [legacy schema 1]}
   ```

   Guidance and warnings:

   - `relay: none` + candidate ready: `Enable portably with /knowzcode:relay or set relay: other.`
   - Automatically/configured unavailable target: warn that ordinary work may visibly fall back to native Phase 2A.
   - Explicit unavailable intent cannot be known from a status-only check; remind that explicit requests stop with remediation.
   - Any active-state/config mismatch: show both; do not mutate either during status.
   - Gemini: `Relay is native-only on Gemini in this version; relay configuration is informational.`

6. **Team Knowledge (Knowz)**

   Knowz can be reached in more than one way. Check them in this order and stop at the first that lists vaults:

   1. The CLI: `command -v knowz`, then `knowz vault list --json`. Exit code `3` means installed but not signed in.
   2. MCP tools under any prefix: `mcp__knowz__list_vaults`, a claude.ai connector (`mcp__claude_ai_<connector name>__list_vaults`), or another alias. If none is loaded, search the deferred tools once with `ToolSearch` (`knowz list_vaults`).

   Say "Not connected" only when both checks fail. Then check whether `knowz-vaults.md` exists in the project root.

   Report:
   ```
   ## Team Knowledge (Knowz)

   Connection: {knowz CLI | claude.ai connector "name" | MCP server "name" | Not connected}
   Vaults: {count} available ({comma-separated names})
   Routing: {knowz-vaults.md: N vaults, default X | none — run /knowz setup so lookups and captures go to the right vault}
   ```

   When not connected, report the one step that fixes it: `knowz login` if the CLI is installed but signed out; `/knowz setup` if the Knowz plugin is installed; otherwise `/plugin install knowz@knowz-skills`, then `/knowz setup`.

7. **Report Overall Status**

   Combine all sections into a single status report.

   ```
   ## Overall

   All systems operational. Ready for /knowzcode:work.
   ```

   Or if issues found:
   ```
   ## Issues Found

   {list issues with suggested remediation}
   ```

## Output Format

Use clear status indicators:
- Present: Working perfectly
- Missing: File or component not found
- Warning: Configured but issues detected

## Related Skills

- `/knowz setup` — Connect Knowz and choose this project's vaults
- `/knowzcode:setup` — Initialize KnowzCode in project
- `/knowzcode:work` — Start a feature (uses Knowz when connected)

## Important Notes

- **Works without Knowz**: KnowzCode runs fully without a vault; it just cannot use or add to team knowledge
- **No credentials shown**: Never display full API keys
- **Clear guidance**: Always suggest next steps if issues found

Execute this status check now.
