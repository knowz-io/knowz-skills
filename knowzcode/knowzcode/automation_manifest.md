# KnowzCode Automation Manifest

This manifest describes the resources that support the KnowzCode workflow. Skills and agents ship in the installed KnowzCode plugin; hosts without plugin-packaged agent files (such as Codex) load the matching portable role contracts from `knowzcode/agent_roles.md` into native subagents.

## Skills

Each skill is invoked by name. Claude Code and Gemini CLI use the `/knowzcode:<name>` form; other hosts list the same skills without the prefix.

| Skill | Purpose |
| --- | --- |
| `work` | Feature workflow with TDD, quality gates, and structured phases |
| `explore` | Research and planning before implementing |
| `audit` | Read-only quality audits (spec, architecture, security, integration, compliance); on Claude Code also `harness`, an audit of the project's agent instructions |
| `fix` | Targeted single-file micro-fix |
| `setup` | Initialize KnowzCode in a project and generate platform adapters; on Claude Code `--refresh` updates the copied framework files |
| `status` | Framework health, agent availability, MCP and vault summary |
| `continue` | Resume an active Workstream or the latest handoff |
| `regroup` | Write a local handoff before clearing context |
| `finish` | Finish a handoff autonomously through authorized deployment and verification |
| `relay` | Delegate implementation to the other supported coding agent |
| `telemetry` | Investigate production telemetry |
| `telemetry-setup` | Configure telemetry sources |
| `start-work` | Detect implementation intent and route to `work` |
| `regroup-trigger` | Detect pause or hand-off intent and offer `regroup` |

Vault commands (`/knowz setup`, `/knowz save`, `/knowz status`) come from the separate Knowz plugin.

## Agents

| Agent | Phase | Description |
| --- | --- | --- |
| `analyst` | 1A | Impact analysis and Change Set proposals |
| `code-explorer` | 0 / Explore | Budgeted-read feature & test tracer with Exploration Ledger |
| `architect` | 1B | Specification drafting and architecture review |
| `plan-validator` | 1B / Explore | Pre-Gate #2 codebase feasibility validator (6 grounded checks + critical veto) |
| `simplicity-critic` | 1B / Explore | Adversarial over-engineering and proportion critic (`JUSTIFIED \| TRIM \| RETHINK`) |
| `spec-validator-fixer` | 1A / 1B | Safe in-place repair of verified false descriptive spec facts (never alters `VERIFY:`) |
| `builder` | 2A | TDD implementation and verification loops |
| `reviewer` | 2B | Independent ARC/`VERIFY:` compliance, OWASP breadth scan, integration health |
| `lens-loose-ends` | 2B / Audit | Diff-triggered repo-wide mirror, sibling, companion, reuse, and weakened-test lens |
| `lens-errors` | 2B / Audit | Diff-triggered silent-failure and fallback auditor (calibrated for designed degradation) |
| `lens-types` | 2B / Audit | Diff-triggered type-design and boundary-integrity auditor |
| `lens-migrations` | 2B / Audit | Diff-triggered SQL/ORM binding, migration safety, and access-isolation auditor |
| `lens-instructions` | 2B / Audit | Diff-triggered LLM instruction-file consistency and conflict auditor |
| `lens-comments` | 2B / Audit | Diff-triggered comment/docstring rot, surplus narration, and TODO forensics auditor |
| `lens-simplify` | 2B / Audit | Opt-in clarity simplifier (report-only in Phase 2B/audit; snapshot-rollback edit standalone) |
| `smoke-tester` | 2B | Runtime smoke testing |
| `closer` | 3 | Finalization — specs, journal shard, architecture, learning capture |
| `handoff-builder` | Regroup | Disk-verified local continuation handoff builder (`quick` / `full`) |
| `knowledge-liaison` | 0–3 | On-demand context and vault capture |
| `security-officer` | 0–3 | Threat modeling and vulnerability scanning (opt-in, `[SECURITY-BLOCK]`) |
| `test-advisor` | 0–3 | TDD baseline probe, mental mutation probing, excess-test & test quality review |
| `project-advisor` | 0–2 | Backlog curation and idea capture (opt-in) |
| `frontend-designer` | 0–3 | Design questions, mockups, and UI E2E verification (UI projects) |
| `enterprise-enforcer` | 0–3 | Compliance guideline mapping and gate blocking (when compliance is enabled) |
| `microfix-specialist` | - | Scope-gated quick fixes |
| `relay-runner` | 2A | Monitors one external-agent relay leg (Claude Code coordinated-team relay only) |
| `knowledge-migrator` | - | External knowledge import |
| `update-coordinator` | - | Framework self-update |

## State Files

The authoritative state:
- `knowzcode/journal/` — immutable shards, one per work event; the operational record. A Workstream is in flight until its folder gains an `arc-completion` or `workgroup-abandoned` shard. Never edit a shard, never maintain an index file.
- `knowzcode/specs/` — NodeID specifications and as-built node status
- `knowzcode/workgroups/` — session todo queues (local, gitignored)
- `knowzcode/knowzcode_architecture.md` — architecture documentation

Frozen archives, never written to:
- `knowzcode/knowzcode_tracker.md` — pre-journal backlog and node status
- `knowzcode/knowzcode_log.md` — pre-journal operational history
