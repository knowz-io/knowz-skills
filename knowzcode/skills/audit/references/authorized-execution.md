# Authorized Audit Execution

Load this reference only after the user explicitly authorizes runtime writes for an audit. That authorization permits normally permission-gated agent, Team/task-state, or test execution only; it does not authorize any report, artifact, log, Workstream/settings, or vault persistence.

## Common reviewer packet

Every reviewer receives only:

- audit type and exact slice;
- minimum exact read paths and applicable specs/guidelines;
- checkpoint and evidence/tool-call budget;
- a fresh reviewer capsule for a new independent audit, or its own compatible lineage for re-audit;
- bounded output: status, scored findings, severity, file:line/test evidence, unresolved risks, and remaining work.

Agent definitions load automatically. Resolve `MODEL_FOR(agent_name, PROFILE)` and the advisor-guidance placeholder immediately before dispatch. Never give a reviewer builder lineage. Artifact output still requires separate artifact persistence authorization.

## Named-agent route

Always dispatch included KnowzCode subagents by explicit `subagent_type="knowzcode:<role>"` — never fall back to untyped `general-purpose` subagents. Do not form a team for one reviewer. Run locally when smaller; otherwise dispatch one fresh `Agent(subagent_type="knowzcode:reviewer", description="Audit {type}", prompt=<packet>)` for a specific audit or independent reviewers for these disjoint full-audit slices:

1. specification quality plus architecture health (`Agent(subagent_type="knowzcode:reviewer", description="Audit spec and architecture", prompt=<packet>)`);
2. security plus integration (`Agent(subagent_type="knowzcode:reviewer", description="Audit security and integration", prompt=<packet>)`);
3. compliance only when explicitly requested or enabled by the manifest (`Agent(subagent_type="knowzcode:enterprise-enforcer", description="Audit enterprise compliance", prompt=<packet>)`).

Add diff- or scope-matched review lenses (`review_lenses` config or `--lenses=<csv>`, capped by `max_review_lenses`, findings-only, read-only):
- `Agent(subagent_type="knowzcode:lens-loose-ends", description="Lens: repo mirrors and loose ends", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-errors", description="Lens: error handling and silent failures", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-types", description="Lens: type invariants and boundaries", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-migrations", description="Lens: SQL bindings and migration safety", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-instructions", description="Lens: instruction file consistency", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-comments", description="Lens: comment accuracy and surplus", prompt=<packet>)`
- `Agent(subagent_type="knowzcode:lens-simplify", description="Lens: report-only simplification", prompt=<packet>)` *(only when explicitly requested; always `report-only`)*

Add one `Agent(subagent_type="knowzcode:knowledge-liaison", description="Vault audit context", prompt=<packet>)` only for a recorded material vault-backed evidence question. Add `Agent(subagent_type="knowzcode:security-officer", description="Security audit", prompt=<packet>)` or `Agent(subagent_type="knowzcode:test-advisor", description="Test quality audit", prompt=<packet>)` when enabled by `--specialists`, `--specialists=...`, diff triggers, or project defaults. `--no-specialists` clears them. Wait for bounded results and release lineage unless a compatible same-scope re-audit is likely inside its lease.

Example reviewer prompt:

> **Audit scope**: {exact type and slice}
> **Read paths**: {minimum exact paths}
> **Applicable specs/guidelines**: {exact paths or none}
> **Checkpoint**: {checkpoint}
> **Evidence budget**: {bounded budget}
> Return scored findings, severity, file:line/test evidence, unresolved risks, and remaining work.
> {advisor_guidance}

## Coordinated-team route

Use only when Agent Teams is explicitly configured/callable and at least two active reviewers/officers must directly challenge peers or coordinate a shared task graph. The first teammate spawn forms the session-derived team.

Create and pre-assign one task per selected disjoint slice, include the task ID in its scoped prompt, and require the owner to claim and complete only that ID. Team coordination tools are for decision-relevant messages only. A single reviewer never forms a team. Wait for every selected result, request graceful release, and rely on runtime-managed cleanup.

## Authorized tests

Before each test command, state that it may write caches, coverage, snapshots, or generated output and confirm it falls within the explicit runtime-write authorization. Run the narrowest relevant command with normal permission checks. Do not redirect output or persist an artifact unless separately authorized. A test command never grants permission to edit source, settings, reports, logs, Workstreams, or vaults.
