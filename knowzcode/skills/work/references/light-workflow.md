# Tier 2 Light Workflow — Phase Details

> **Paths:** paths that start with `../` or name a sibling reference file (for example `profile-models.md`) are relative to this file's own directory. Paths that start with `knowzcode/`, and bare framework file names such as `knowzcode_loop.md` or `knowzcode_orchestration.md`, refer to the project's `knowzcode/` directory.

Detailed phase instructions for Tier 2 (Light) execution. The lead reads this file when a Light workflow is selected in `/knowzcode:work`.

---

## Contents

- [Setup](#setup)
- [Light Phase 1: Impact Scan + Spec](#light-phase-1-impact-scan--spec)
- [Light Phase 2A: Implementation](#light-phase-2a-implementation)
- [Light Phase 2B: Smoke Testing (Opt-in)](#light-phase-2b-smoke-testing-opt-in)
- [Light Phase 3: Finalization](#light-phase-3-inline)

---

## Setup

Tier 2 runs in the lead session. There is no team, no default agent dispatch, and no context-runtime call. Vault context comes from `/knowzcode:work` Step 3.6: when vaults are enabled and the change touches an area with prior decisions, conventions, or known gotchas, query Knowz directly (CLI or MCP) before drafting the spec.

---

## Light Phase 1: Impact Scan + Spec

Inline.

1. Impact scan: read the affected files, their callers and tests, and anything that mirrors the behaviour being changed; check existing specs
2. **Vault context**: use `VAULT_BASELINE` from Step 3.6. If the affected component has prior decisions or gotchas you have not yet looked up and vaults are enabled, ask directly (`knowz search "past decisions about {affected_component}" --json`, or `search_knowledge`), and factor what you find into the Change Set after checking it against the code.
3. Propose a Change Set (typically 1 NodeID)
4. Draft a lightweight spec (or reference existing spec if found) — use the 4-section format from `knowzcode_loop.md` section 3.2. Minimum: 1 Rule, 1 Interface, 2 `VERIFY:` statements.
5. Present combined Change Set + Spec for approval:

```markdown
## Light Mode: Change Set + Spec Approval

**WorkstreamID**: {wgid}
**Tier**: 2 (Light)
**NodeID**: {NodeID} — {description}
**Affected Files**: {list}

**Spec Summary**:
- Rules: {key decisions}
- Interfaces: {public contracts}
- VERIFY: {criteria list}

**Vault capture after the change**: {what will be saved or amended → vault | nothing durable expected | vaults off} (reply `no capture` to skip it)

Approve Change Set and spec to proceed to implementation?
```

6. **Gate decision**: If `AUTONOMOUS_MODE = true`, log `[AUTO-APPROVED] Light mode gate`. If `AUTONOMOUS_MODE = false` and the user rejects, adjust based on feedback and re-present. Once approved, in either mode, before implementation: The Light gate makes no vault write; the single capture happens in Light Phase 3.
   - Record the Workstream and its NodeIDs in `knowzcode/workgroups/{wgid}.md`. Do not write `[WIP]` rows to `knowzcode_tracker.md` — it is a frozen archive.
   - Pre-implementation commit: inspect `git status --short` and scoped diffs, then run `git add -- {approved-spec-paths} {any-new-journal-shards}`. Verify `git diff --cached --check` and `git diff --cached --name-only`; abort on any unapproved path before `git commit -m "KnowzCode: Light spec approved for {wgid}"`. Record the commit SHA in the Workstream file: it is the baseline the new tests must fail against.

---

## Light Phase 2A: Implementation

Implement it yourself, test-first. You have already read the one to three affected files in Light Phase 1, so a fresh agent would only re-read them.

1. For each `VERIFY:` criterion (`V1`, `V2`, … by position — see `knowzcode_loop.md` section 3.2), write a test that fails for the right reason and run it to see it fail. Keep the failing output as RED evidence for the shard.
2. Write the code that makes it pass, then refactor with the tests green.
3. Self-verify: every `VERIFY:` criterion has a passing test, the same behaviour is not left unchanged in a sibling path, and the relevant suite, lint, and build pass.

Dispatch a builder instead when the user passed `--subagent`, or the profile is `advisor` (execution on Sonnet with the advisor tool): `Agent(subagent_type="knowzcode:builder", description="Light Phase 2A implementation", prompt=<standard Phase 2A packet>)` using `spawn-prompts.md`, with the lightweight spec, assigned VERIFY IDs, owned files, the pre-implementation SHA, and constraints.

There is no separate audit phase in Tier 2. If the change turns out to be security-sensitive or larger than the Light criteria, stop and move it to Tier 3, where the independent reviewer runs.

---

## Light Phase 2B: Smoke Testing (Opt-in)

Only if user explicitly requested smoke testing (e.g., `--smoke-test` in `$ARGUMENTS` or natural language: "smoke test", "test it running", "verify it works"):

Dispatch a fresh independent smoke-tester via `Agent(subagent_type="knowzcode:smoke-tester", description="Smoke test", prompt=<bounded task packet>)`. Do not fork or resume the builder lineage.

If smoke test fails: fix the failures yourself (or resume the builder when Phase 2A was delegated), then re-run the smoke-tester. 3-iteration cap, then escalate. App lifecycle managed by smoke-tester (see `../../../agents/smoke-tester.md`).

If user did not request smoke testing, skip to Light Phase 3.

---

## Light Phase 3 (Inline)

After implementation passes:
1. Update spec to As-Built status. Before overwriting, note any `VERIFY:` line that changed or was dropped since the Light Phase 1 approval, old and new wording verbatim. A VERIFY criterion is never dropped, weakened, or substituted to pass without a recorded user decision giving the old and new wording. Optionally append ` [test: <path>::<test name>]` to a criterion its test proves.
2. Write one immutable ARC-completion shard at `knowzcode/journal/YYYY-MM/{wgid}/YYYYMMDDTHHMMSSZ-arc-completion-{shortid}.md`. Do not prepend `knowzcode_log.md` and do not write status rows to `knowzcode_tracker.md` — both are frozen archives.
   ```markdown
   ---
   wgid: {wgid}
   type: arc-completion
   timestamp: [ISO-8601 UTC]
   agent: lead
   nodeids: [list]
   knowz_sync: pending
   summary: Light mode (Tier 2) — {one-line outcome}
   ---

   Light mode (Tier 2). {brief summary of implementation}.

   - **TDD Baseline:** self-reported RED evidence — {test names and the failing output kept before the code existed}. Not independently verified (Tier 2 has no reviewer).
   - **Verification Criteria Delta:** {None, or old wording → new wording with the user decision}
   ```
3. **Architecture**: if the change added, renamed, or removed a NodeID, update `knowzcode/knowzcode_architecture.md` to match (see `knowzcode_loop.md` section 3.5).
4. **Knowledge capture** (skip entirely when `MCP_AGENTS_ENABLED = false`, e.g. `--no-mcp`: make no vault or pending-queue write and say so in the report):
   - Decide what a future session would want to find: a decision and its reason, a convention established, a gotcha or root cause. If the change produced nothing of that kind, record "nothing durable to capture" in the shard and make no write.
   - If the user replied `no capture` at the gate, make no vault or queue write and say so in the report.
   - Otherwise make one direct write by the rules in `../SKILL.md` Phase 3 item 4: search for an existing item on the subject and amend it by its exact `KnowledgeId`, including its status check and the `get` and `update` fallback when the CLI reports "API route was not found"; create only for a new subject. Route by `knowz-vaults.md`. Never turn an amend whose target is missing into a silent create.
   - If what you learned differs from the capture shown at the gate, name the difference in the report.
   - Write a returned ID back as `**KnowledgeId:**` in the Workstream file.
   - If the write still fails, check whether it was applied anyway, then retry once through the other route only when it reaches the same vault ID. Otherwise queue the item exactly once in project-root `knowz-pending.md` and announce: `**Vault capture queued — {reason}. Run /knowz flush to send it.**`
5. **Completion checklist** — check each item or report the failure to the user:
   - [ ] Workstream file `knowzcode/workgroups/{wgid}.md` exists and its `**Status**` is set to `Closed` (an `Active` status makes `/knowzcode:continue` treat the Workstream as still open)
   - [ ] ARC-completion journal shard written with required frontmatter
   - [ ] No writes made to `knowzcode_log.md` or `knowzcode_tracker.md`
   - [ ] Vault capture made, queued once, or skipped with the reason stated

   "Light" means fewer phases, not fewer artifacts.
6. Final commit: inspect `git status --short` and `git diff -- {explicit-approved-paths}`; stage only the approved specs, the new journal shard, an updated `knowzcode_architecture.md` if any, and approved implementation files (the Workstream file is gitignored, `knowz-pending.md` is a local queue, and the tracker is a frozen archive) with `git add -- {explicit-approved-paths}`. Verify `git diff --cached --check` and the exact `git diff --cached --name-only` list before `git commit -m "feat: {goal} (Workstream {wgid})"`. Never stage a directory wholesale.
7. Report completion.

**DONE** — Lightweight workflow: one context from scan to commit. Not run: separate analysis and spec agents, the independent reviewer, scanners, and specialists.

> **Note on compliance in Tier 2**: use per-agent compliance criteria by default. If blocking compliance is required or explicitly requested, route to Tier 3 or dispatch one fresh enterprise-enforcer; never silently omit active blocking controls.
>
> **Note on UI design in Tier 2**: frontend-designer is not spawned in Light mode. If the user explicitly requests design review in a Light workflow, the lead recommends `--tier full` for the design-intensive scope.
