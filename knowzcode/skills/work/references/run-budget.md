# Run Budget — Work Skill

Read this only when the run has a budget: `--time-budget=<duration>`, `--max-budget-usd=<n>`, or the same limit stated in the user's words ("you have 30 minutes", "keep this under $5"). A run with no budget ignores this file.

A budget tells you how much the person is willing to spend on this change, so that you can plan the depth of the work to it and stop to ask before you overrun it. It is not permission to do less than the workflow requires.

## What is measured and what is declared

**Time is measured.** Record the start when the budget is parsed and compare against it later:

```bash
date -u +%s   # epoch seconds; elapsed = now - start
```

Write both to the Workstream file so that a resumed session keeps the same clock:

```markdown
**Run Budget**: time 45m (started 2026-01-15T10:02:11Z, epoch 1768471331); declared ceiling $5
```

Time spent waiting for the user at a gate counts, because it is wall-clock time the person can see. A session that resumes the Workstream (`../../continue/SKILL.md` restores this line) keeps the budget only when the user gives one again in their own words; otherwise it asks whether the old budget still applies instead of reporting it as long exhausted.

**Dollars are declared, not metered.** This session cannot read what it has spent. Do not report a dollar figure the host did not give you, and do not stop on a guess. The declared ceiling does three things:

- It is announced with the execution mode, so the person sees what you understood.
- It goes in every packet (see Packets below), so a subagent plans its depth to it.
- It informs the plan at Gate #1 (see Planning below).

A hard dollar stop belongs to the host. For a headless run the person passes the CLI's own flag, `claude -p --max-budget-usd <n>`, and the host ends the session at that figure. When a subagent's result reports its token usage, you may repeat that figure as reported; it is not the run's total.

A cap on the account's usage percentage is not offered, because nothing the session can call reports that percentage. If the user asks for one, say so and offer a time budget instead.

Relay legs keep their own controls (`relay_timeout_minutes`, `relay_claude_max_budget_usd`). Relay time counts against the time budget. If a relay setting is larger than what is left, tell the user before the leg starts.

## What a budget never changes

A budget never removes a fixed step, and it does not shorten one either: a spec with token criteria, a test that was never seen failing, or a reviewer told to read instead of probe is the step removed under another name. In every tier and mode these still happen, in this order, at their normal depth:

1. Specs with `VERIFY:` criteria before code.
2. Test-first implementation, with the failing run kept as evidence.
3. In Tier 3, the fresh independent review before Gate #3, and the re-audit that Phase 2B requires after a HIGH or CRITICAL gap or a `FAILED` baseline.
4. Every role that a risk rule activated or that can block a gate: `lens-migrations` on a database diff, a selected `security-officer`, an active `enterprise-enforcer`, and the frontend designer in blocking mode.
5. The safety pauses listed in Step 2.5 and at Gate #3.
6. The durable records: As-Built specs, the journal shard, explicit-path staging, and the vault capture when a vault is configured.

If the budget runs out before one of these has happened, the run pauses (see Checkpoints). It does not go on without it, in autonomous mode or otherwise.

The reason is measured, not assumed. A low-effort model that was shown a tight dollar cap skipped the spec, the review, the shard, and the commit, and its code then failed checks that the same model passed when it ran the workflow. Another, given two minutes, kept every step and made each one short: no failing run was kept and the reviewer read the code without probing it. A run that cannot fit the fixed steps does them in order as far as it gets, says so, and pauses; it does not do less and call the result complete.

## Planning to the budget

At Gate #1 (in Tier 2, the Light gate), judge whether the fixed steps for this Change Set fit. If they clearly do not, say so in the gate summary and give the choices: narrow the Change Set, raise the budget, or proceed and checkpoint. In autonomous mode, proceed with the fixed steps and put the same note in the gate summary.

Spend on the fixed steps first. Discretionary depth runs only while it fits: spec critics, the lenses that `--thorough` or `--lenses` added, `test-advisor`, `project-advisor`, a smoke test, and any audit round beyond the ones Phase 2B requires. When you leave one out for the budget, list it as `skipped for budget` in the Gate #3 summary (in Tier 2, the completion report), so that the person can ask for it.

## Checkpoints

Check the clock at each phase boundary and before each dispatch. Two thresholds matter.

**At 80% of the time budget**, hold a checkpoint at the next safe boundary (between phases, or between a fix round and the next step):

- **Interactive:** report in three lines where the run is, what is finished, and what the fixed steps still need. Ask one question with three answers: extend the budget, finish the fixed steps only, or pause now.
- **Autonomous:** do not ask. Drop the remaining optional depth, note `[BUDGET-CHECKPOINT]` in the Workstream file, and continue with the fixed steps.

**At 100%**, finish the step in hand only if it is within a few minutes of done (a test suite that is running, a reviewer already dispatched whose report Gate #3 needs). Otherwise stop at the next safe point, which is the tests passing or the last edit left in a state that still builds; do not wait for the phase to end. Then pause:

1. Update the Workstream file. Keep `**Status**: Active`, because that is how a later session finds the Workstream, and add `**Paused**: budget ({time budget} used at {phase})` with what is done, what remains, and the pre-implementation commit.
2. Leave the working tree as it is. Never commit or finalize unreviewed work as complete to fit a budget; a Tier 3 change that has not had its independent review is not at Gate #3.
3. Report:

```markdown
[BUDGET-PAUSE] {wgid} — time budget {budget} used
**Reached**: {phase and last completed step}
**Remaining**: {fixed steps not yet done}
**Skipped for budget**: {optional items, or none}
Say "continue" to resume. State a new time budget in the same message if you want one.
```

In interactive mode, ask before pausing at 100% when the remaining work is short; the person may prefer ten more minutes to a second session.

## Packets

Every packet sent while a budget is set carries one line after the turn ceiling:

```
Run budget: {time left} of {time budget} left; declared ceiling ${n}
```

Leave out the half that was not set. Give the reviewer the time that is actually left, not a share of it: the review is a fixed step, and a reviewer that believes it is short of time reads code instead of running probes.

## Reporting

Add one line to the Workflow Complete report (or to the pause report):

```markdown
- Budget: {time used} of {time budget}; declared ceiling ${n} (not metered); skipped for budget: {items | none}
```
