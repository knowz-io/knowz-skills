# Quality Gates — Work Skill

Full gate templates, autonomous mode handling, gap loop mechanics, and capture policy. The Lean flow in `../SKILL.md` carries compact versions of the three gates; load this file when specialists, officers, review lenses, a smoke test, or parallel builders are part of the run.

## Vault Capture Policy

Knowledge is captured once, at Phase 3, by the lead, directly (the `knowz` CLI or the active Knowz MCP tools; see `../SKILL.md` Step 3.6 and Phase 3). Gates do not write to the vault and do not need a classification call: keep notable decisions, findings, and corrections in the Workstream file as the phases go, and consolidate them into the final capture.

Capture before Phase 3 only when waiting would lose or mislead:

- the user asked for it explicitly (a `Log:` request);
- a HIGH/CRITICAL security finding;
- a correction or deprecation of a vault entry that is actively wrong.

Each capture follows the same rule: search for an existing item on the subject, amend it when one exists, create only for a new subject, use the amend fallback in `../SKILL.md` Phase 3 item 4 when the CLI amend route is missing, and if the write still fails queue the item exactly once in project-root `knowz-pending.md`. Gate #3 lists the planned capture, and `no capture` skips it. When vaults are disabled (`--no-mcp`), make no vault or pending-queue write and say so in the completion report.

`knowzcode/context_efficiency_runtime.mjs vault-delta` remains available as a dedup aid when several agents returned overlapping capture candidates: classify the consolidated set once at Phase 3. It is not called per gate, and never for a run with a single writer.

## Contents

- [Quality Gate #1: Change Set](#quality-gate-1-change-set)
- [Quality Gate #2: Specifications](#quality-gate-2-specifications)
- [Phase 2A Output](#phase-2a-output)
- [Quality Gate #3: Audit Results](#quality-gate-3-audit-results)
- [Gap Loop](#gap-loop)
- [Phase 3 Output](#phase-3-output)

---

## Quality Gate #1: Change Set

Present the Change Set for user approval:

```markdown
## Approval Gate #1: Change Set

**WorkstreamID**: {wgid}
**Proposed Change Set** ({N} nodes):
{NodeIDs with descriptions}

**Dependency Map** (only when builders will run in parallel):
{NodeID parallelism groups}

**Risk Assessment**: {Low/Medium/High}

### Specialist Reports                    [only when SPECIALISTS_ENABLED non-empty]
**Security Officer**: {risk assessment per NodeID, attack surface changes, threat model}
**Architect**: {architecture impact, layer touch points, pattern alignment}
**Test Advisor**: {coverage baseline, test strategy recommendations per NodeID}

### Group D Officer Reports               [only when Group D officers active]
**Frontend Designer**: {per-NodeID UI impact rating, design questions surfaced via Design Questions Bundle, design VERIFY needs proposed to architect}  [if FRONTEND_DESIGNER_ENABLED]
**Enterprise Enforcer**: {active guidelines count, goal-relevant guideline IDs, per-NodeID guideline map}                                              [if ENTERPRISE_ENFORCER_ENABLED]

Approve this Change Set to proceed to specification?
```

**Autonomous Mode**: If `AUTONOMOUS_MODE = true`, present gate info for transparency, log `[AUTO-APPROVED] Gate #1`, and proceed immediately.
If `AUTONOMOUS_MODE = false`: If rejected — revise the Change Set with the user's feedback (re-run the analyst when Phase 1A was delegated). If approved — record the approved NodeIDs in the Workstream file, proceed.

---

## Quality Gate #2: Specifications

Present specs for batch approval:

```markdown
## Approval Gate #2: Specifications

**Specs Drafted**: {count}
| NodeID | File | Key VERIFY Criteria |
|--------|------|---------------------|
| ... | ... | ... |

### Pre-Gate #2 Spec Critics               [only when spec_critics active]
**Plan Validator**: Feasibility Score: {XX}/100 | Unresolved Criticals: {N} | Recommendation: {Proceed / Revise / Reject}
**Simplicity Critic**: Verdict: {JUSTIFIED / TRIM / RETHINK} | Key cut / confirmation: {one line}

### Specialist Reports                    [only when SPECIALISTS_ENABLED non-empty]
**Architect**: {specs align with component map, drift concerns, pattern consistency}
**Test Advisor**: {spec testability assessment, recommended test types per NodeID}

### Group D Officer Reports               [only when Group D officers active]
**Frontend Designer**: {spec design VERIFY coverage — a11y, responsive, empty/loading/error, theme tokens}                                                                  [if FRONTEND_DESIGNER_ENABLED]
**Enterprise Enforcer**: {spec coverage: covered VERIFY criteria from blocking guidelines / required; advisory coverage; [COMPLIANCE-BLOCK-SPEC] flagged if blocking-tier ignored}  [if ENTERPRISE_ENFORCER_ENABLED]

Review specs and approve to proceed to implementation?
```

**Autonomous Mode**: If `AUTONOMOUS_MODE = true`, present gate info for transparency, log `[AUTO-APPROVED] Gate #2`, and proceed immediately.
If `AUTONOMOUS_MODE = false`: If rejected — re-run specs needing revision. If approved — pre-implementation commit, proceed.

**Pre-Implementation Commit:**
```bash
git status --short
git diff -- {approved-spec-paths} {new-journal-shards}
git add -- {approved-spec-paths} {new-journal-shards}
git diff --cached --check
git diff --cached --name-only
git commit -m "KnowzCode: Specs approved for {WorkstreamID}"
```

Resolve `{approved-spec-paths}` to an explicit, reviewed list before running these commands. Abort if the staged name list contains anything outside the approved specs and newly created journal shards. `knowzcode/workgroups/` is gitignored local session state and is never staged; `knowzcode_tracker.md` is a frozen archive and has no changes to stage. Never stage the `knowzcode/` directory wholesale.

---

## Phase 2A Output

When implementation completes, record files changed, tests written, RED evidence, and test results in the Workstream file. They feed the reviewer packet and the Phase 3 capture.

---

## Quality Gate #3: Audit Results

Present audit results:

```markdown
## Approval Gate #3: Audit Results

**ARC Completion**: {X}%
**Criteria Coverage**: {covered VERIFY count}/{total VERIFY count} | Scope definition gaps: {count}
**TDD Baseline**: {VERIFIED | FAILED — criteria with no failing test at baseline | UNVERIFIED (reason)}
**Security Posture**: {status}
**Gaps Found**: {count}
**Smoke Test**: {PASS / FAIL / SKIPPED — reason}

### Review Lenses                         [only when a lens ran]
**Triggered Lenses**: {list of lenses run + skipped reasons}
**Adjudication Summary**: {accepted findings routed to gap loop / rejected false positives / clean lenses}

### Specialist Reports                    [only when SPECIALISTS_ENABLED non-empty]
**Security Officer**: Findings: {N} | Critical: {N} | High: {N} | {completed details, or NOT SELECTED}
**Architect**: Drift: {Yes/No} | Pattern Violations: {N} | {details}
**Test Advisor**: TDD Compliance: {%} | Missing Edge Cases: {N} | Quality: {Good/Adequate/Poor} | {details or [Pending]}
**Project Advisor**: New REFACTOR tasks: {N} | Ideas captured to vault: {N}

### Group D Officer Reports               [only when Group D officers active]
**Frontend Designer**: E2E Flows: {count} | Design VERIFY: {met}/{total} | Wiring: {COMPLETE/GAPS} | a11y: {PASS/CONCERNS} | Responsive: {360/768/1280 verified} | Console: {clean/N warnings} | {[DESIGN-CONCERN] HIGH findings or PASS}                [if FRONTEND_DESIGNER_ENABLED]
**Enterprise Enforcer**: Blocking violations: {N} | Advisory violations: {N} | ARC coverage: {X}% (blocking) / {Y}% (advisory) | {[COMPLIANCE-BLOCK] tagged or PASS}                                                                              [if ENTERPRISE_ENFORCER_ENABLED]

### Smoke Test Results                      [only when smoke-tester was spawned]
**Status**: {PASS / FAIL}
**Method**: {API / Chrome / Playwright}
**Launch**: {how app was started, or "user-provided"}
**Checks**: {count passed} / {count total}
**Findings**: {details or "All checks passed"}

**Recommendation**: {proceed / return to implementation}

How would you like to proceed?
```

> **Advisory visibility**: When `COMPLIANCE_CONFIG.show_advisory_issues: false` (default true), the Enterprise Enforcer report shows blocking-tier violations and counts only — advisory-tier rows and the "Advisory violations" count are omitted across Gates #1–#3. Blocking-tier reporting and `[COMPLIANCE-BLOCK]` are never suppressed.

**Autonomous Mode**: If `AUTONOMOUS_MODE = true`:
- **Safety check**: If security-officer was selected but its final report is missing or pending → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — selected security review has not completed.`
- **Safety check**: If any security finding rated HIGH or CRITICAL (from reviewer OR security-officer `[SECURITY-BLOCK]`) → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — HIGH/CRITICAL security finding requires manual review.`
- **Safety check**: If any `[COMPLIANCE-BLOCK]` tag is present (from enterprise-enforcer) → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — blocking-tier compliance violation requires manual review.`
- **Safety check**: If `FRONTEND_DESIGNER_BLOCKING_CONFIG = true` AND any `[DESIGN-CONCERN-BLOCK]` tag is present (frontend-designer officer mode) → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — blocking design concern requires manual review.`
- **Safety check**: If ARC completion < 50% → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — ARC completion below 50% requires manual review.`
- **Safety check**: If criteria coverage is incomplete or any scope-definition gaps remain → **PAUSE** autonomous mode for this gate. Announce: `> **Autonomous Mode Paused** — assigned acceptance criteria coverage is incomplete.`
- **Safety check**: If closing the gate would drop, weaken, or substitute a `VERIFY:` criterion → **PAUSE** autonomous mode for this gate. Present the old and proposed wording and record the user's decision in the Workstream file. A VERIFY criterion is never dropped, weakened, or substituted to pass without a recorded user decision giving the old and new wording.
- **Test-first baseline**: `FAILED` (a criterion for new or changed behaviour has no test that fails at the pre-implementation commit) is a gap and enters the gap loop; a labelled regression guard that passes there is not a failure; the reviewer re-checks the baseline after the fix. If it is still `FAILED` after the gap loop → **PAUSE** autonomous mode for this gate. `UNVERIFIED` does not pause the run, but it is reported at the gate and in the completion summary with its reason, never as a pass.
- **Safety check**: If the lead disputes a reviewer gap that is HIGH/CRITICAL, or that concerns a `VERIFY:` criterion or the test-first baseline → **PAUSE** autonomous mode for this gate and present the reviewer's finding beside the lead's evidence. Lower-severity disputes are listed in the gate summary with evidence.
- If safety checks pass and gaps found → log `[AUTO-APPROVED] Gate #3 — proceeding to gap loop`, auto-proceed to gap loop.
- If safety checks pass and no gaps → log `[AUTO-APPROVED] Gate #3`, auto-proceed to Phase 3.

If `AUTONOMOUS_MODE = false`: User decides — proceed / fix gaps / modify specs / cancel. A "modify specs" decision that changes a `VERIFY:` line is recorded in the Workstream file with the old and new wording so finalization carries it into the ARC-completion shard.

---

## Gap Loop

### Lean mode (the lead built it)

1. Read the reviewer's gap report against the code and confirm each gap is real. A gap you believe is wrong is reported at Gate #3 with evidence, not silently dropped.
2. For each confirmed gap, write a regression test that reproduces it and watch it fail; then fix it, and fix the same defect wherever else it appears.
3. Re-run the full suite and the consolidated verification.
4. Re-audit for risk, not routine: when a gap was HIGH or CRITICAL, the baseline was `FAILED`, or a fix rewrote behaviour well beyond the reported lines. One re-audit is the norm. Resume the same reviewer with the bounded fix delta; if it cannot be resumed, dispatch one fresh reviewer with a **delta re-audit** packet (the earlier gap list and the fix diff) so it does not repeat the full audit. A further round needs an open HIGH or CRITICAL finding. For Medium and lower gaps, the regression tests and the consolidated verification are the proof. A finding that asks for behaviour the specs never covered is built now only if HIGH or CRITICAL; otherwise it goes to `Debt & Gaps`.
5. **3-iteration cap**: more than 3 gap-fix rounds pauses autonomous mode: `> **Autonomous Mode Paused** — Scope {N} failed 3 gap-fix iterations. Manual review required.`

### Delegated mode (per scope, resume-first)

1. Lead reads each reviewer's structured gap report from its bounded result.
2. The lead resumes the scope's builder by agent ID with only the gap delta: file path, `VERIFY:` criterion or checklist item, expected vs actual, checkpoint, and artifact path. The builder adds a failing regression test for each gap before fixing it.
3. The builder fixes the bounded gaps, re-runs the affected tests, and returns its bounded result.
4. The lead resumes the same independent reviewer with only the fix delta and waits for the bounded re-audit result.
5. Update the Workstream ledger after each round. (In the optional coordinated-team mode the same steps are also rendered as tasks — see the appendix in [parallel-orchestration.md](parallel-orchestration.md).)
6. Each builder-reviewer pair repeats independently until clean — no cross-scope blocking unless dependencies require it
7. Keep builder/reviewer handles through the bounded gap-loop lease. Resume with a delta; do not replay full specs or raw logs.
8. **3-iteration cap per scope**: If a scope exceeds 3 gap-fix iterations without resolution, **PAUSE** autonomous mode for that scope (even if `AUTONOMOUS_MODE = true`). Announce: `> **Autonomous Mode Paused** — Scope {N} failed 3 gap-fix iterations. Manual review required.`

### Microtask Coverage Rule

When implementation uses microtasks, Gate #3 cannot be marked clean until the lead confirms:
- Every microtask has assigned acceptance criteria.
- Every required NodeID `VERIFY:` criterion is covered by at least one completed and audited scope.
- Cross-microtask integration criteria are audited after all dependent microtasks land.
- Scope-definition gaps from reviewers are resolved by clarifying or creating a missing microtask, not by sending the same implementation back through a gap loop.

### Smoke Test Gap Loop

If the smoke-tester reports failures:
1. Lead resumes the builder owning the failing code with the smoke failure list
2. Builder fixes, re-runs unit tests, returns its fix result
3. Lead resumes the smoke-tester to re-run
4. Smoke-tester re-runs against the running app
5. **3-iteration cap**: If smoke test exceeds 3 iterations, pause autonomous mode: `> **Autonomous Mode Paused** — Smoke test failed 3 iterations. Manual review required.`

Smoke gap loop runs parallel with per-scope reviewer gap loops. Gate #3 waits for both to pass.

### Sequential or Named-Agent Mode

Resume the compatible builder with the failing VERIFY IDs, concise evidence, artifact path, checkpoint, and next action. Then resume the same independent reviewer for re-audit of that bounded delta. Start a replacement only when role/scope/spec/checkpoint/model/effort/tools/permissions/sensitivity or transcript availability invalidates lineage; record the reason and use a fresh capsule. Repeat until Gate #3 is clean or the iteration cap pauses the workflow.

---

## Compliance Sign-Off (Phase 3 Entry)

Applies only when enterprise compliance is enabled AND `COMPLIANCE_CONFIG.require_signoff_for_finalization: true` (manifest default: `false`). Checked by the lead at the transition from Gate #3 to Phase 3, before finalization starts. Evaluate in order:

1. **Nothing to enforce → PROCEED.** If there were no active enforcement sources this Workstream (the enterprise-enforcer was legitimately SKIPPED for "no active non-empty guidelines" and no `enterprise.md`/vault source applied), the sign-off is vacuously satisfied — record "no active guidelines; sign-off N/A" and proceed to Phase 3. Do NOT block.
2. **Unresolved blocking violation → BLOCK.** Otherwise, if any blocking-tier compliance finding (`[COMPLIANCE-BLOCK]` / `[COMPLIANCE-BLOCK-SPEC]`) is still unresolved, **block finalization** and route back to the gap loop. Announce: `> **Finalization blocked** — require_signoff_for_finalization is true and {N} blocking compliance violation(s) are unresolved.`
3. **Active guidelines but no audit ran → BLOCK once.** If active guidelines/sources existed but no compliance audit executed (enforcer disabled/unavailable AND the reviewer fallback did not run), block and run `/knowzcode:audit compliance` (or re-enable the enforcer) to produce a result to sign off. Announce: `> **Finalization blocked** — compliance is enabled with active guidelines but no compliance audit ran; running one now.`
4. **Audit ran, no unresolved blocking → PROCEED.** Record the sign-off in Workstream context and proceed to Phase 3.

This gate is a safety exception: cases 2–3 pause even when `AUTONOMOUS_MODE = true`. When `require_signoff_for_finalization: false`, Phase 3 proceeds normally; advisory violations never block.

---

## Phase 3 Output

### Vault Capture (before reporting completion)

When vaults are enabled, make the Phase 3 capture described in the Vault Capture Policy above and in `../SKILL.md` Phase 3: one direct pass by the lead covering decisions, conventions, gotchas, as-built contracts, corrections to stale vault entries, and enterprise guideline provenance when compliance is active. Amend existing items by their exact `KnowledgeId`; an amend or update without a known `KnowledgeId` is not converted into a create — search for the item first, and create only when the subject is new. For a large batch the lead may hand the consolidated list to one `knowz:writer`; once a writer starts, it alone queues its failures and returns `QUEUED_IDEMPOTENCY_KEY` confirmations, and nothing is queued twice.

If Knowz cannot be reached, queue each item once in project-root `knowz-pending.md` and announce: `**Vault capture skipped — Knowz unavailable at Phase 3. Queued: {items}. Run /knowz flush to sync.**` A required capture is never skipped silently.

### Vault Write Checklist (Tier 3)

Before reporting "Workflow Complete", verify:
- [ ] Workstream file created and updated to "Closed" in `knowzcode/workgroups/`
- [ ] ARC-completion journal shard written at `knowzcode/journal/YYYY-MM/{WorkstreamID}/` with required frontmatter (`wgid`, `type`, `timestamp`, `agent`, `nodeids`, `knowz_sync`, `summary`)
- [ ] No writes made to `knowzcode_log.md` or `knowzcode_tracker.md` (both frozen archives)
- [ ] Vault capture made (or each failed item queued exactly once in `knowz-pending.md` and announced to the user; or skipped with the reason stated when vaults are disabled)
- [ ] Specs updated to As-Built / FINAL status
- [ ] TDD baseline result recorded in the shard (`VERIFIED`, or `UNVERIFIED` with its reason)
- [ ] Changed, dropped, or added `VERIFY:` lines recorded in the ARC-completion shard with old and new wording and the user decision
- [ ] As-built specs, components, diagrams, integration contracts, corrections/deprecations, and enterprise guideline provenance captured or explicitly skipped with reason
- [ ] Smoke test approach captured (if smoke testing ran): launch method, endpoints tested, test method, project-specific quirks

Update workstream to "Closed" and report:

```markdown
## Workflow Complete

**WorkstreamID**: {wgid}
**Primary Goal**: {$ARGUMENTS}
**Status**: CLOSED
**TDD Baseline**: {VERIFIED | FAILED — accepted by user decision | UNVERIFIED (reason)}

- NodeIDs completed: {list}
- Specs finalized: {count}
- Tech debt scheduled: {count REFACTOR_ tasks}
- TDD baseline: {VERIFIED | UNVERIFIED (reason)}
- Vault captures: {completed / skipped — reason}
```
