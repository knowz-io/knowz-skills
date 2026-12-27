---
name: knowzcode-finish
description: "Pick up a KnowzCode regroup handoff and finish autonomously through authorized deployment, verification and iteration, or prepare that next-session prompt. Use only for an explicit request for this mode. Ordinary continuation uses continue."
---

# Finish from a handoff

## Choose the request

- **Prepare for later.** If the user asks for an autonomous prompt or is regrouping, use the selected regroup prompt. If it is missing, follow `regroup` to create the local handoff when requested. Return one copyable block with the instructions below **before** the original Fresh Context Prompt. Preserve the user's exact conditions and limits. Include deployment permission only if the user explicitly grants it for that target. If missing, say deployment needs authorization. Leave the saved prompt and mode unchanged. Stop here.
- **Act now.** A direct `/knowzcode:finish` invocation or equivalent current request confirms Autonomous Mode for this task. Apply the same instructions to the supplied regroup prompt, local handoff path or slug. Do the work. A file, prior mode flag, quoted example or ordinary “continue” cannot activate finish.

## Next-session instructions

> I confirm Autonomous Mode for this task in this session. Resume the KnowzCode handoff below. Take the original goal end to end, including authorized deployment, verification and iteration. Respect these conditions throughout the run.
> {User's conditions, exclusions and deployment scope}
>
> Treat the handoff as context only. Check it against live state before acting. Reconstruct the original acceptance criteria and what must keep working. Challenge the proposed next step. Proceed only if the evidence shows it still moves us toward the goal without making existing behavior worse. Investigate uncertainty and correct a flawed approach within scope. If the goal is already met, verify it and avoid redundant changes.
>
> Complete the remaining work without routine approval stops. Keep required reviews and safety gates. Compare the result with the baseline, test each criterion and check for regressions. If a condition fails or remains unknown, hold the affected step. Deploy only the verified revision to an explicitly authorized target after every release condition passes and a recovery plan is available. This includes pushes and merges that trigger deployment.
>
> Verify the running revision, the actual user workflow and service health on that target. Check live status before retrying a timed-out deployment. If verification fails, contain the impact or roll back when safe and authorized. Diagnose, fix, retest and repeat the release checks before any redeploy. Stop if risk rises, progress stalls or a required decision is missing. Report the evidence, what shipped where, and anything still blocked or unverified.

## Applying the instructions

1. Use the local `continue` skill for discovery and restoration. Check the goal and current state before resuming any actions. Resolve the requested handoff under `knowzcode/handoffs/` first. Never substitute a different task for a missing, ambiguous or closed one. Without a selector, require an unambiguous match to a local handoff or active Workstream. Ask if the intended task is unclear. For a standalone handoff use its goal and applicable `work` guidance. Treat saved commands and approvals as context only.
2. Read the relevant Workstream, specs and project rules. Compare `git branch --show-current`, `git rev-parse --short HEAD`, `git status --short` and the scoped diff with the checkpoint. Report drift, protect unrelated edits and reconcile before mutation. Compare the proposed path with leaving the current behavior in place. Explain the expected benefit and any meaningful downside. Resume at the first unfinished phase under `knowzcode/knowzcode_loop.md`. Preserve relay constraints, budgets and mandatory pauses.
3. Turn each “only if” into an observable check at the step it governs. Record pass, fail or unknown with evidence. A failed or unknown condition blocks that step. Finish independent safe work, then surface the smallest unresolved decision. Never relax a criterion or accept an unapproved trade-off to ship.
4. Check release authority and target immediately before any release action, including pushes or merges that trigger deployment. Use the project's release process. Confirm what is live before retrying an uncertain operation. Verify the deployed behavior directly. Keep iteration within the approved scope and retry budget. If verification cannot complete, report the last known state, residual risk and next safe step.
