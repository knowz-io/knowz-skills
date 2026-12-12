# KnowzCode Development Methodology

This project uses KnowzCode: specs first, tests first, and approval gates.

## Read First

Before feature work, read:

- `knowzcode/knowzcode_loop.md`: the complete workflow
- `knowzcode/knowzcode_project.md`: project context and stack
- `knowzcode/knowzcode_architecture.md`: architecture
- `knowzcode/journal/README.md`: how journal entries work. Work in flight is found from `knowzcode/journal/*/*/`

If `knowzcode/` does not exist, suggest `/knowzcode:setup`.

## Pick a Tier

- **Fix:** one file, under 50 lines, no effect on other components. Use `/knowzcode:fix`.
- **Light:** up to 3 files and one NodeID, with nothing security-sensitive, architectural, or external. Show the Change Set and the spec together at one gate. Then build test-first, check your own work, and finalize.
- **Full:** anything else. Follow every phase below.

## Phases

### 1A: Impact Analysis

- Find the components the goal affects.
- Create NodeIDs for new capabilities (PascalCase domain concepts). Check existing specs for overlap first.
- Present the Change Set. STOP until it is approved.

### 1B: Specification

- Write specs with four sections: Rules & Decisions, Interfaces, Verification Criteria, Debt & Gaps.
- Give each spec at least two `VERIFY:` statements.
- Present the specs. STOP until they are approved.
- Commit the specs alone, as the checkpoint before implementation.

### 2A: Implementation

- For each criterion, write a failing test, then the smallest code that passes, then refactor.
- Run the full test suite, linter, and build.

### 2B: Audit

- Compare the code with the specs, read-only. Use a fresh reviewer.
- Report the completion percentage, gaps, security concerns, and the planned vault entry.
- STOP for the user's decision.

### 3: Finalization

- Update specs to describe what was built.
- Write one immutable journal entry at `knowzcode/journal/YYYY-MM/<WorkstreamID>/YYYYMMDDTHHMMSSZ-arc-completion-<shortid>.md`.
- Check the architecture document for drift.
- Commit explicit paths only.

## Rules

- Stop at each gate for approval. If the user asks for autonomous mode ("approve all", "hands off"), show each gate and continue. Still stop for high or critical security findings, blocking compliance violations, blockers, and any change to an approved `VERIFY:` criterion.
- Never drop, weaken, or replace a `VERIFY:` criterion without the user's recorded decision.
- Tests come first for all feature work.
- Never write to `knowzcode/knowzcode_log.md` or `knowzcode/knowzcode_tracker.md`. They are frozen archives.
- Keep the number of specs under 20. Merge specs when their domains overlap by more than half.

## Fixes

1. Write a test that fails because of the bug, or say why that is impractical.
2. Make the smallest change that fixes it.
3. Run the affected tests.
4. Write one `microfix` journal entry.
5. Commit with a `fix:` prefix.

## Knowz Vault

Knowz holds the team's earlier decisions and known problems. It is optional.

- **Look things up** before planning, when the goal touches an area with earlier decisions. Check the results against the code.
- **Save once**, at the end of the run, following the capture rules in `knowzcode/knowzcode_loop.md`. Write complete entries with names, paths, and reasons.
- **Show the target vault and title at the last gate.** Approval of the gate covers the save. Skip it if the user says "no capture".
- **Amend** an existing entry on the same subject instead of creating a second one.
- **Pass `vaultId`** on every write. `knowz-vaults.md` in the project root says which vault to use.
- If a save fails, add the entry once to `knowz-pending.md` and tell the user.

To connect, the user runs this in a terminal:

```bash
gemini mcp add --transport http --scope user knowz https://mcp.knowz.io/mcp
```

Check the connection with `/mcp`. If it asks for a sign-in, run `/mcp auth knowz`. New users create an account at https://app.knowz.io/register.
