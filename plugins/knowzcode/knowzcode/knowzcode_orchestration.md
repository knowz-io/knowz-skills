# KnowzCode Orchestration Configuration

**Purpose:** Project-level defaults for team sizing and agent orchestration. Read by `/knowzcode:work` and `/knowzcode:audit` at startup. Per-invocation flags override these settings.

---

## Builder Configuration

```yaml
# Maximum concurrent builders when implementation is delegated in parallel
# (default: 2, range: 1-3). On Claude Code the default run has no builder agent:
# the lead implements inline and one fresh reviewer verifies. This cap applies
# only when --parallel (or a Change Set with large disjoint subsystems) splits
# the build across agents.
max_builders: 2

# Maximum NodeIDs per builder dispatch on hosts that split work per NodeID
# (Codex, Gemini; default: 1, range: 1-2). Claude Code assigns a builder one
# cohesive scope (the whole Change Set, or one disjoint partition) and does not
# use this value to split work.
builder_node_limit: 1
```

---

## Specialist, Lens, and Critic Defaults

```yaml
# Specialists enabled by default for this project (default: none)
# These activate without needing --specialists on every invocation.
# Per-invocation --no-specialists overrides this setting.
# Values: security-officer, test-advisor, project-advisor
default_specialists: []

# Examples:
# default_specialists: [security-officer]
# default_specialists: [security-officer, test-advisor]
# default_specialists: [security-officer, test-advisor, project-advisor]

# Review lenses in Phase 2B and authorized audits (default: auto)
# auto: risk-triggered on Claude Code. The independent reviewer covers the
#       ground; the only lens dispatched automatically is lens-migrations, when
#       the diff touches database schema, SQL, ORM models, migrations, or
#       row-level security. (Codex and Gemini still treat auto as "every lens
#       the diff matches".)
# all:  every lens the diff matches (lens-migrations, lens-errors,
#       lens-loose-ends, lens-types, lens-instructions, test-advisor,
#       lens-comments), capped by max_review_lenses. Same as --thorough.
#       lens-simplify is opt-in only (--lenses=simplify).
# off:  no lenses (the reviewer still runs)
# [list]: explicit subset, e.g. [lens-loose-ends, lens-errors, lens-types]
review_lenses: auto

# Maximum diff-triggered review lenses dispatched per Workstream (default: 4, range: 1-7)
max_review_lenses: 4

# Pre-Gate #2 spec/plan critics in Tier 3 and /knowzcode:explore Planning mode (default: auto)
# auto: risk-triggered on Claude Code. plan-validator (codebase feasibility)
#       and simplicity-critic (necessity/proportion) run when the Change Set
#       has three or more NodeIDs, or under the advisor profile. (Codex and
#       Gemini still run them on every Tier 3 spec under auto.)
# all:  run both on every Tier 3 spec and saved explore plan. Same as --thorough.
# off:  skip pre-Gate #2 critics
# [list]: explicit subset, e.g. [plan-validator] or [plan-validator, simplicity-critic]
spec_critics: auto
```

---

## MCP Agent Configuration

```yaml
# Enable Knowz vault lookups and capture when vaults are configured (default: true).
# The lead queries and writes Knowz directly (knowz CLI, or the Knowz MCP tools);
# knowz:reader / knowz:writer agents are optional helpers for large batches.
# Set to false to skip all vault operations even when vaults exist.
mcp_agents_enabled: true
```

---

## Execution Profile

```yaml
# Controls model assignments and execution strategy (default: frontier).
# This value is chosen ONCE: /knowzcode:setup asks at setup; if the line is
# missing, the first /knowzcode:work asks and persists the answer here.
# No workflow run re-asks — edit this line (or pass --profile) to change.
#
# frontier: (default) Lean execution on Opus. The lead plans, builds, and
#          finalizes in its own context and one fresh independent reviewer
#          verifies. Every agent runs on its own model assignment (mostly
#          Opus); nothing is routed to Fable unless you ask:
#            fable_plan: true / --fable-plan       planning agents (analyst,
#              architect, plan-validator, simplicity-critic) run on Fable
#            execute_on_fable: true / --fable-execution   execution agents too
#          The reviewer and review lenses are never routed to Fable by the
#          profile. Fable is the most expensive model; a Fable-routed agent
#          falls back to Opus automatically if Fable is unavailable (no error).
#          REQUIRES (for Fable): direct Anthropic API or Claude Platform on AWS.
#
# standard: All agents use their frontmatter model assignments (mostly Opus).
#          (`teams` is accepted as a deprecated alias.)
#          Works on any Claude Code version, any API provider. Ignores the
#          Fable opt-ins below.
#
# advisor: Cost-optimized using Claude Code's advisor tool.
#          Builder, reviewer, closer, smoke-tester, and microfix-specialist
#          run on Sonnet; the advisor tool provides Opus-level guidance when
#          strategic decisions arise. Strategic agents (architect, analyst,
#          security-officer) stay on Opus.
#          Uses the normal adaptive delegation router; it never forces Agent Teams.
#          REQUIRES: Claude Code v2.1.100+, direct Anthropic API access.
#
# classic: Forces plain subagent delegation with no conversation
#          inheritance and no advisor. Use when you want deterministic
#          single-threaded execution.
profile: frontier

# Opt-in Fable planning for the `frontier` profile (default: false).
# When true, the planning agents (analyst, architect, plan-validator,
# simplicity-critic) run on Fable and write a deeper spec for the Opus
# builder. Planning is delegated to those agents when this is on. No effect
# unless profile is `frontier`. Per-invocation flag: --fable-plan.
fable_plan: false

# High-value escape hatch for the `frontier` profile (default: false).
# When true, the execution agents (builder, closer, smoke-tester,
# frontend-designer, microfix-specialist, knowledge-migrator,
# update-coordinator) run on Fable — for the rare job where the
# implementation itself needs frontier-level reasoning. No effect unless
# profile is `frontier`. Per-invocation flag: --fable-execution.
execute_on_fable: false
```

See `references/profile-models.md` in the work skill of the installed KnowzCode plugin for the full profile → agent-model mapping.

> **Codex note:** profile-based per-agent model routing (frontier's opt-in Fable routing through `fable_plan` and `execute_on_fable`, and advisor's Sonnet routing) is a **Claude Code** capability. The Codex skills run their native coordinator/subagent flow and do not switch models per agent, so on Codex `profile:`, `fable_plan:`, and `execute_on_fable:` are informational only — kept for cross-platform config parity — and do not change behavior. (Claude Code honors them in full.)

---

## Context-Efficiency Configuration

```yaml
context_efficiency:
  enabled: true
  # off|observe|shadow|canary|on. Defaults off. When enabled is true, adapters
  # call context_efficiency_runtime.mjs for routing, capsule, lineage, privacy,
  # and result-policy safety checks on delegated work. Rollout controls only
  # whether an adaptive recommendation is applied and whether redacted telemetry
  # is recorded. Claude Code does not call the runtime for a run with a single
  # writer (the default lean run); it applies when two or more builders write
  # concurrently.
  rollout: off
  # When explicitly selected through that runtime, observe records actual
  # decisions and shadow also records the recommendation without applying it.
  # quality|balanced|economy|latency. Keep model/profile changes separate from
  # routing experiments so measured savings remain attributable.
  profile: balanced
  max_active_inherited: 2
  max_nesting_depth: 2
  warm_lease_minutes: 20
  mcp_health_ttl_minutes: 15
  # ephemeral for tiny read-only checks; durable for material/resumable work;
  # artifact for large raw output. "material" selects automatically.
  disk_handoff_threshold: material
  telemetry: local
  canary_percent: 10
```

A non-`off` rollout stage is active only when the adapter calls context_efficiency_runtime.mjs for the decision and records its redacted event according to that stage. This activation guard does not control safety: when `enabled: true`, direct capsule/privacy, lineage, ownership, reviewer-independence, and result-policy validation still runs and fails closed even at `rollout: off`.

Telemetry keeps **logical**, **billed**, and **outcome** measures separate. Read `knowzcode/context_efficiency.md` only when delegation, context reuse, or efficiency measurement is active.

---

## Cross-Agent Relay Configuration

```yaml
# The current host plans, reviews, and finalizes; the resolved external target
# implements and performs bounded fix rounds. Values:
#   none   — native Phase 2A (default)
#   other  — portable opt-in: Claude host -> Codex, Codex host -> Claude
#   auto   — same complement resolution as other on supported hosts
#   claude — literal Claude CLI target
#   codex  — literal Codex CLI target (backward compatible with v0.20)
# Persist `other` when the project should relay from either supported host.
# Per-invocation: --relay=none|auto|other|claude|codex. An unambiguous natural-
# language request such as "have Claude implement" overrides this config too.
relay: none

# Target transport (default: auto).
# Codex target: auto uses codex MCP when callable, otherwise exec.
# Claude target: auto uses exec/stream-json; Claude MCP is not an agent relay.
# mcp: force Codex MCP (register first:
#       claude mcp add --transport stdio --scope user codex -- codex mcp-server).
# exec: force the target CLI subprocess transport with in-turn polling.
relay_transport: auto

# Codex target settings. Existing v0.20 configs using relay_model,
# relay_effort, relay_fix_effort, and relay_sandbox remain valid fallback keys.
relay_codex_model: gpt-5.6-sol
relay_codex_effort: xhigh
relay_codex_fix_effort: high
relay_codex_sandbox: workspace-write

# Claude target settings. `dontAsk` keeps headless runs non-interactive; the
# relay separately allowlists implementation tools and enables strict Bash
# sandboxing (`failIfUnavailable: true`, `allowUnsandboxedCommands: false`).
# Never make bypassPermissions the default.
relay_claude_model: opus
relay_claude_effort: high
relay_claude_fix_effort: high
relay_claude_permission_mode: dontAsk
# Positive USD ceiling applied to each Claude relay leg through
# `--max-budget-usd`. Null/omitted means no CLI dollar ceiling is invented.
relay_claude_max_budget_usd: null

# Target fix rounds before the host takes over remaining fixes (default: 2,
# range: 1-3). Per-invocation flag: --relay-max-fix-rounds=N.
relay_max_fix_rounds: 2

# Minutes before a running leg reaches its time-budget decision checkpoint
# (default: 90). At 15 minutes remaining the runner recommends continue-live,
# interrupt-and-resume, or stop; reaching the checkpoint is not an automatic
# kill. Clamp to at least 7 for Codex and 12 for Claude. No flag override.
relay_timeout_minutes: 90
```

See `knowzcode/relay_execution.md` for the full relay protocol (resolution, detection, state machine, and failure fallbacks).

> **Platform note:** relay is supported when the host is Claude Code or Codex. Gemini keeps these keys only for cross-platform config parity and runs native Phase 2A.

---

## Frontend Designer Configuration

```yaml
# Frontend designer activation (default: auto).
#
# auto:  Auto-activate when UI surface is detected (Glob for index.html, *.tsx,
#        *.jsx, *.vue, *.svelte, *.razor, _Host.cshtml, main.dart, manifest.json,
#        *.xaml). Skip on CLI-only / library projects.
# true:  Force-enable even on CLI/library projects.
# false: Force-skip entirely.
#
# Per-invocation flags: --frontend-designer / --no-frontend-designer override.
# Mode constraints: Tier 3 only. Skipped in Tier 2 Light and sequential delegation.
frontend_designer: auto

# Officer mode for frontend-designer (default: false).
# When true: HIGH design findings are tagged [DESIGN-CONCERN-BLOCK] and pause
# autonomous mode at Gate #3 (analogous to security-officer's [SECURITY-BLOCK]).
# When false (default): HIGH findings are advisory ([DESIGN-CONCERN] tag) and
# do not pause gates.
#
# Per-invocation flag: --frontend-designer-blocking overrides to true.
frontend_designer_blocking: false

# Behavior for Design Questions Bundle in autonomous mode (default: pause).
#
# pause:                   Lead pauses autonomous mode and surfaces questions to
#                          the user via AskUserQuestion (safety default — avoids
#                          building the wrong UI silently).
# accept-recommendations:  Lead auto-replies with the frontend-designer's
#                          recommended option per question and logs
#                          [AUTO-DESIGN-DEFAULTED]. Use only when you trust the
#                          recommendations and want fully unattended runs.
frontend_designer_autonomous_defaults: pause
```

---

## Enterprise Enforcer Configuration

The enterprise-enforcer agent (v0.16.0+) auto-activates when `knowzcode/enterprise/compliance_manifest.md` exists with `compliance_enabled: true` and at least one enforcement source is present — an active non-empty guideline, a `knowzcode/enterprise.md` file, or a configured vault/KnowledgeId guideline source (Step 2.6.2 of the work skill in the installed plugin, with its `references/parallel-orchestration.md`, holds the authoritative logic). No additional config key is needed — the manifest itself declares intent. Per-invocation flags `--enterprise-enforcer` (force-on) and `--no-enterprise-enforcer` (force-skip, use per-agent fallback paths) override.

---

## Override Precedence

| Setting | Config Default | Flag Override |
|---------|---------------|--------------|
| max_builders | `max_builders:` | `--max-builders=N` |
| builder_node_limit | `builder_node_limit:` | `--builder-node-limit=N` |
| default_specialists | `default_specialists:` | `--specialists`, `--no-specialists` |
| review_lenses | `review_lenses:` | `--lenses=<csv>`, `--no-lenses`, `--thorough` |
| max_review_lenses | `max_review_lenses:` | `--max-lenses=N` |
| spec_critics | `spec_critics:` | `--spec-critics[=csv]`, `--no-spec-critics`, `--thorough` |
| mcp_agents_enabled | `mcp_agents_enabled:` | `--no-mcp` |
| profile | `profile:` | `--profile={advisor\|standard\|classic\|frontier}` |
| fable_plan | `fable_plan:` | `--fable-plan` |
| execute_on_fable | `execute_on_fable:` | `--fable-execution` |
| context_efficiency | `context_efficiency:` block | provider/runtime capability and rollout policy |
| relay | `relay:` | `--relay=none\|auto\|other\|claude\|codex` or unambiguous natural language |
| relay target model | `relay_codex_model:` / `relay_claude_model:` | `--relay-model=` |
| relay target effort | `relay_codex_effort:` / `relay_claude_effort:` | `--relay-effort=` |
| relay_max_fix_rounds | `relay_max_fix_rounds:` | `--relay-max-fix-rounds=N` |
| frontend_designer | `frontend_designer:` | `--frontend-designer`, `--no-frontend-designer` |
| frontend_designer_blocking | `frontend_designer_blocking:` | `--frontend-designer-blocking` |
| enterprise-enforcer (auto from manifest) | `compliance_manifest.md` `compliance_enabled:` | `--enterprise-enforcer`, `--no-enterprise-enforcer` |

Per-invocation flags always win. `--specialists` adds to defaults; `--no-specialists` clears all.
