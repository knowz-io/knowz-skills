# Subagent Architecture

> **Advanced.** You do not need this page to use KnowzCode. It lists every agent, when it runs, and how the hosts differ.

**On Claude Code the default run uses one agent from this page: the `reviewer`.** The lead, which is your main session, plans, builds test-first, and finalizes. Every other role runs only when one of these applies:

- A flag asks for it: `--thorough`, `--specialists`, `--lenses`, `--spec-critics`, `--parallel`, `--subagent`, `--fable-plan`, and [others](./workflow-reference.md#flags).
- The profile delegates the work: `advisor` or `classic`.
- The change carries the specific risk that the role covers.

Gemini runs the same lean flow. Codex follows the same phases and gates through its own execution contract (`knowzcode/codex_execution.md`). Lens and critic defaults are the same on every host.

The lead owns all user communication, quality gates, Workstream state, decisions on review findings, and commits. Agents do one bounded job and return a structured result.

---

## Design Principles

1. **Invoke included subagents by type.** On Claude Code, every dispatch for a shipped role passes `Agent(subagent_type="knowzcode:<role>", ...)` (or `knowz:reader` / `knowz:writer` for vault I/O). Never silently downgrade a shipped role to `general-purpose`.
2. **Narrow critics beat overloaded generalists.** Phase 2B keeps `reviewer` focused on ARC/`VERIFY:` contract compliance and integration health, while diff-triggered fresh lenses (`lens-*`) inspect specific failure classes in isolation.
3. **Match review depth to risk.** `auto` adds only the migrations lens, and only for database changes. With `all` or `--thorough`, the lead reads the diff and runs the lenses that match it, up to `max_review_lenses`.
4. **Critique larger plans before writing code.** When the plan critics are active, before Gate #2 or in `/knowzcode:explore` planning mode, `plan-validator` checks feasibility against live code while `simplicity-critic` checks necessity and proportion. `spec-validator-fixer` repairs provably false descriptive claims without altering prescriptive requirements.
5. **Universal agent hygiene across every role:**
   - **Git custody:** Read-only and review agents never run mutating git (`add`, `commit`, `push`, `reset`, `checkout`, `restore`, `stash`, `branch`, `tag`, `merge`, `rebase`, `cherry-pick`, `clean`). Only the lead stages and commits.
   - **Database custody:** Review agents never apply migrations or write to any database.
   - **Negative boundaries:** Every agent explicitly declares what it does *not* check and which sibling agent owns that concern.
   - **Findings-only + lead adjudication:** Review lenses never edit product code or issue ship/merge verdicts. They return evidence-cited findings; the lead verifies and routes accepted items into the builder gap loop.
   - **Anti-false-positive calibration:** A clean review (`JUSTIFIED`, zero findings, `APPROVE`) is a valid, expected outcome. Critics never manufacture findings to justify invocation.
   - **Independent reviewer lineage:** Reviewers and review lenses always start fresh from specs, diff, and code. They never inherit or resume the builder's context.

---

## Agent Roster

### 1. Core Workflow Lifecycle (6)

| Agent | Phase | Focus |
|---|---|---|
| `analyst` | 1A | Impact analysis, NodeID classification, Change Set proposal, dependency map |
| `architect` | 1B | Lean 4-section specifications with testable `VERIFY:` criteria; architecture alignment |
| `builder` | 2A | Strict TDD implementation (Red-Green-Refactor) within assigned NodeID/microtask & owned files |
| `reviewer` | 2B | Independent READ-ONLY ARC/`VERIFY:` compliance, OWASP breadth scan, integration health |
| `smoke-tester` | 2B | Live runtime verification (boot app, API/UI checks, teardown after E2E) |
| `closer` | 3 | As-built spec updates, immutable ARC-completion journal shard, architecture drift, `FinalCaptureDelta` |

### 2. Diff-Triggered Review Lenses (7)

Fresh, read-only agents that run alongside `reviewer` in Phase 2B and return findings only. `auto` runs only `lens-migrations`. In `/knowzcode:audit` they run only when you pass `--agents` or `--lenses=<list>`.

| Agent | Matches When `all` or `--thorough` Is Set | What It Checks |
|---|---|---|
| `lens-loose-ends` | Almost every code/doc diff (new functions or edits to existing code/config) | Reads **the rest of the repo** for untouched mirrors, sibling guards, companion tests/docs left behind by copies, duplicated helpers, and weakened assertions |
| `lens-errors` | Diff touches `try`/`catch`, error returns, fallbacks, retries, or promise handlers | Silent failures, over-broad catches, unobservable fallbacks. Allows for intentional **designed degradation** |
| `lens-types` | Diff adds/edits types, interfaces, schemas, validators, or JSON/DB mappers | Boundary integrity (*parse, don't validate*), dual-encoded data, forged casts, schema-vs-interface drift, illegal states |
| `lens-migrations` | Diff touches DB migrations, SQL, ORM queries, or RLS/access-policy paths | Binding traps (vector/JSON/list-to-scalar/guessed columns), migration ordering/reversibility, deploy-contract gaps, scope isolation |
| `lens-instructions` | Diff touches `.md` prompts, skills, agents, templates, or protocol docs | Structural & semantic cross-file consistency, broken references, terminology drift, instruction conflicts, embedded-copy drift |
| `lens-comments` | Diff adds/edits multi-line docstrings, comments, or deletes `TODO`/`FIXME` | Signature/control-flow comment rot, surplus AI narration, trap-test rationale, dropped debt markers |
| `lens-simplify` | Optional / last lens (always **report-only** during Phase 2B and audit; edit-with-snapshot only when explicitly requested) | Clarity simplifications preserving behavior, public interfaces, tests, migrations, scoping, and observability |

> **Test-quality lens integration:** Mental mutation probing (`<`↔`<=`, negated `if`, dropped guard, swapped `&&`/`||`) and excess-test detection are built directly into `test-advisor` rather than split into a duplicate agent. With `review_lenses: all` or `--thorough`, `test-advisor` can also run in Phase 2B when test files or non-trivial conditional logic change.

### 3. Pre-Build Plan & Spec Critics (3)

| Agent | Phase / Skill | Focus |
|---|---|---|
| `plan-validator` | Pre-Gate #2 & `/knowzcode:explore` (Planning) | Grounded feasibility check against **existing code** across 6 areas (Files, Patterns, Deps, APIs, Scope, Risk) with arithmetic score + critical veto |
| `simplicity-critic` | Pre-Gate #2 & `/knowzcode:explore` (Planning) | Adversarial necessity/proportion review ("do we actually need this?") returning `JUSTIFIED`, `TRIM`, or `RETHINK` |
| `spec-validator-fixer` | Step 6 Spec-Reuse Validation & post-refactor hygiene | Fixes provably false *descriptive* facts in specs/plans in place (`SAFE-FIX` / `SUGGEST` / `FLAG-ONLY`) while refusing to alter *prescriptive* requirements |

### 4. Focused Discovery & Continuation Helpers (2)

| Agent | Phase / Skill | Focus |
|---|---|---|
| `code-explorer` | Stage 0 & `/knowzcode:explore` | Replaces generic Stage 0 scanners: budgeted-read feature tracer (Phase A: Glob/Grep skeleton map → Phase B: targeted reads, barrel hopping, mandatory Exploration Ledger) |
| `handoff-builder` | `/knowzcode:regroup` | Disk-verified continuation handoff builder (`QUICK` vs `FULL` depth), verifying git state and referenced paths on disk before writing `knowzcode/handoffs/` |

### 5. Domain Officers, Specialists & Utilities (10)

| Agent | Activation | Focus |
|---|---|---|
| `security-officer` | Opt-in (`--specialists=security` / `default_specialists`) or security-sensitive scope | STRIDE-lite threat modeling + deep OWASP/language vulnerability review (`[SECURITY-BLOCK]`) |
| `test-advisor` | Opt-in (`--specialists=test`), or matched by the diff under `review_lenses: all` or `--thorough` | Baseline TDD probe, mental mutation probing, assertion quality, excess-test detection |
| `project-advisor` | Opt-in (`--specialists=project`) | Backlog curation, `REFACTOR_` proposals, tech debt ideas |
| `frontend-designer` | Full tier, when the approved Change Set changes visible UI (`frontend_designer: auto`), or on request | Design Questions Bundle, UI spec `VERIFY:` criteria, live browser E2E audit |
| `enterprise-enforcer` | Full tier, when `compliance_manifest.md` has `compliance_enabled: true` and an active guideline with content | Guideline mapping, ARC coverage, `[COMPLIANCE-BLOCK]` gate authority |
| `knowledge-liaison` | Optional legacy role, on request only. On Claude Code the lead queries and writes Knowz directly (CLI or MCP) | Targeted `ReaderRequest` / `WriterRequest` preparation (never spawns children itself) |
| `microfix-specialist` | `/knowzcode:fix --isolate`, `--fable-execution`, or the `advisor` profile. Otherwise the lead makes the fix itself | Scope-gated single-file fixes (<50 lines, no ripple) |
| `relay-runner` | Optional coordinated-team relay only (Claude Code only) | Monitors one external-agent relay leg with filtered progress and time checkpoints |
| `knowledge-migrator` | Manual utility | Imports external docs/wikis into specs and vault candidates |
| `update-coordinator` | Manual utility | Merges KnowzCode framework updates while preserving project customizations |

---

## Lens Selection

`review_lenses: auto` (the default in `knowzcode/knowzcode_orchestration.md`) is risk-triggered on every host: the reviewer runs, and `lens-migrations` is added when the diff touches database schema, SQL, ORM models, migrations, or row-level security. With `review_lenses: all` or `--thorough`, the lead runs `git diff --name-status {baseline_sha}` (plus untracked files) after implementation completes and activates every matching lens:

1. **`reviewer` always runs** (owns the `VERIFY:` contract, the test-first baseline check, and integration health; one reviewer for the whole Workstream unless parallel builders produced partitions too large for one).
2. **`lens-loose-ends`**: runs whenever production code, tests, config, or docs are modified or new functions are added.
3. **`lens-migrations`**: runs whenever the diff touches migrations, `*.sql`, schema/ORM/query-builder files, or RLS/access-policy files.
4. **`lens-errors`**: runs whenever the diff adds/modifies `try`/`catch`, `except`, `recover`, error returns, fallback defaults, retries, or `.catch(`.
5. **`lens-types`**: runs whenever the diff adds/modifies types, interfaces, schemas (`zod`, `pydantic`, JSON Schema, `struct`, `enum`), casts (`as `), or DB/API mappers.
6. **`lens-instructions`**: runs whenever the diff touches `SKILL.md`, `agents/*.md`, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, prompt templates, or methodology docs.
7. **`lens-comments`**: runs when the diff adds/edits substantial docstrings/comments or deletes `TODO`/`FIXME` annotations.
8. **`lens-simplify`**: runs **only** when explicitly requested (`--lenses=simplify` or `review_lenses` list includes `simplify`), always in `report-only` mode inside Phase 2B/audit.
9. **`test-advisor`**: when not already active via `--specialists=test`, may run as a diff-triggered Phase 2B check when tests change or non-trivial branching logic is added.

**Budget cap:** Default `max_review_lenses: 4` concurrent/total lenses per Workstream (in this order of priority: `lens-migrations` → `lens-errors` → `lens-loose-ends` → `lens-types` → `lens-instructions` → `test-advisor` → `lens-comments` → `lens-simplify`). Override with `--lenses=<csv>` or disable with `--no-lenses`.

**Lead adjudication:** Every lens returns findings only (never edits, never declares pass/fail for the gate). The lead verifies high-signal findings against code, drops false positives or items already settled by approved specs, and routes accepted findings into the scope builder's gap-fix resume.

---

## Differences Between Hosts

The roles and their boundaries are the same on every host. How they are packaged and started differs:

| Host | Agent Surface | How Roles Run | Notes |
|---|---|---|---|
| **Claude Code** | `knowzcode/agents/*.md` (28 files) | `Agent(subagent_type="knowzcode:<role>", ...)` with `MODEL_FOR()` profile overrides (`frontier`, `standard`, `advisor`, `classic`) | All roles, including `relay-runner` |
| **OpenAI Codex** | `knowzcode/agent_roles.md` (mirrored to `plugins/knowzcode/knowzcode/agent_roles.md`) | Coordinator loads the matching role contract from `knowzcode/agent_roles.md` into semantic `spawn` (`explorer` for read-only critics/lenses/exploration, `worker` for writers) | Same role contracts. The Codex plugin does not ship the Claude `agents/` files |
| **Gemini CLI** | `knowzcode/.gemini/agents/knowzcode-*.md` (27 files) | Native Gemini local subagents with Gemini tool names (`read_file`, `write_file`, `replace`, `grep_search`, `list_directory`, `run_shell_command`) | All roles except `relay-runner`, because Gemini does not support relay |
| **Cursor / Copilot / Windsurf** | `knowzcode/agent_roles.md` + `platform_adapters.md` | Host reads `knowzcode/agent_roles.md` for role checklists and applies them inline or via host subagents | Same checklists and custody rules |

---

## Related Documentation

- [`knowzcode/agent_roles.md`](../knowzcode/agent_roles.md): Canonical portable role contracts used by Codex and non-Claude hosts
- [`knowzcode/knowzcode_orchestration.md`](../knowzcode/knowzcode_orchestration.md): `review_lenses`, `spec_critics`, `default_specialists`, and profile configuration
- [Execution profiles](./execution-profiles.md): The model each agent runs on
- [`knowzcode/claude_code_execution.md`](../knowzcode/claude_code_execution.md): Claude Code subagent dispatch, resume, fork, and optional Team semantics
- [`knowzcode/codex_execution.md`](../knowzcode/codex_execution.md): Codex semantic operations and role-pack dispatch contract
