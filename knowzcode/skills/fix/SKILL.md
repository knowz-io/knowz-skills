---
name: fix
description: "Execute a targeted micro-fix for single-file changes under 50 lines. Use when asked to fix a small bug, typo, or localized issue. Redirects to /knowzcode:work for larger changes."
user-invocable: true
argument-hint: "[target] [summary]"
---

# KnowzCode Micro-Fix

Execute a targeted micro-fix within the KnowzCode framework.

**Usage**: `/knowzcode:fix <target> <summary>`
**Example**: `/knowzcode:fix src/auth/login.ts "Fix null reference in password validation"`

**Goal**: the reported defect is gone, a test proves it, the relevant tests and linters pass, and the change is recorded in one immutable `microfix` journal shard and one `fix:` commit.

By default the current session does the fix itself, inline, with no subagent. Pass `--isolate` to hand it to `knowzcode:microfix-specialist` in a fresh context instead.

## When NOT to Trigger

- Change spans **multiple source files** or **>50 lines** → use `/knowzcode:work`
- Change needs **exploration first** before fixing → use `/knowzcode:explore`
- User wants a **codebase audit**, not a targeted fix → use `/knowzcode:audit`
- User is asking "how to fix" (question, not action) → answer directly, don't invoke skill

---

## Scope Guard

This command is for micro-fixes only. Before changing anything, confirm:

| Criteria | Required |
|----------|----------|
| Change affects ≤1 source file (plus its test file) | ✓ |
| Change is <50 lines | ✓ |
| No ripple effects to other components | ✓ |
| No new dependencies introduced | ✓ |
| The change area has a test suite you can run and extend | ✓ |

If any criterion fails, stop and suggest `/knowzcode:work` for full orchestration. Do not attempt a partial fix.

---

## Workflow Steps

### 1. Validate Scope
- Confirm the fix meets the micro-fix criteria above.
- If scope exceeds the limits, redirect to `/knowzcode:work`.

### 2. Load Context
- Read the target file to understand the current implementation.
- Find the existing tests for the affected code and the command that runs them.
- If a spec covers the file, note its NodeID and the `VERIFY:` line the fix restores or touches.

### 3. Reproduce First (test-first)
- Run the existing tests for the area. If one already fails because of the bug, that is your reproduction.
- Otherwise, write a focused test that fails because of the bug, run it, and confirm it fails for the expected reason before touching the implementation.
- If a failing test is impractical (for example, a typo in a string no test reads, or a comment fix), say why in one sentence. That reason goes into the journal shard.

### 4. Implement Fix
- Apply the minimal change required.
- Follow existing code patterns and style.

### 5. Verification Loop

A fix is done only when the relevant tests have actually run and passed in this session. Reading the code and judging it correct is not verification.

```
REPEAT until all checks pass:
  1. Run relevant tests:
     - The reproduction test from step 3
     - Unit tests covering the changed code
     - Integration tests if the fix touches boundaries
     - E2E tests if the fix affects user-facing behavior

  2. If tests FAIL:
     - Analyze failure
     - Apply corrective fix
     - Restart verification from step 1

  3. If tests PASS:
     - Run static analysis / linter
     - If issues found, fix and restart from step 1

  4. All checks pass → exit loop
```

If the loop cannot converge within the micro-fix scope (the real cause lives in another file, or the fix keeps growing), stop and redirect to `/knowzcode:work` with what you learned.

**Test Selection Guidance:**
| Fix Type | Required Tests |
|----------|---------------|
| Logic bug in function | Unit tests for that function |
| API endpoint fix | Unit + Integration tests |
| UI/UX fix | Unit + E2E tests |
| Configuration fix | Integration tests |
| Data handling fix | Unit + Integration tests |

### 6. Record and Commit
- Write one immutable `microfix` journal shard at `knowzcode/journal/YYYY-MM/<WorkstreamID>/YYYYMMDDTHHMMSSZ-microfix-<shortid>.md`, using `ungrouped` when no Workstream is active. Required frontmatter: `wgid`, `type`, `timestamp`, `agent`, `nodeids`, `knowz_sync`, `summary` (see `knowzcode_loop.md` section 2.1). Set `agent` to `lead` for an inline fix and `microfix-specialist` for an isolated one.
- Never prepend to `knowzcode/knowzcode_log.md` and never write rows to `knowzcode/knowzcode_tracker.md`; both are frozen archives.
- In the shard body, record:
  - **Reproduction**: the failing test you wrote or the existing test that failed, or the reason a failing test was impractical.
  - **Verification**: which test and lint commands ran and passed.
  - **Spec Impact**: the affected NodeID and the quoted `VERIFY:` line the fix restores or touches (`None` when no spec covers the file). If the fix needs a `VERIFY:` line changed, it is not a micro-fix; redirect to `/knowzcode:work`.
- Stage by explicit path only: the changed source file, its test file if touched, and the new shard. Never use `git add -A` or `git add .`.
- Commit with a `fix:` prefix.

---

## Arguments

- `target` (required): NodeID or file path that requires the micro-fix
- `summary` (required): One-line description of the requested change

## Example Usage

```
/knowzcode:fix src/auth/login.ts "Fix null reference in password validation"
/knowzcode:fix NODE_AUTH_123 "Update error message formatting"
/knowzcode:fix src/auth/login.ts "Fix null reference" --isolate
```

## Flags

| Flag | Effect |
|------|--------|
| `--isolate` | Dispatch the fix to `knowzcode:microfix-specialist` in a fresh context instead of fixing inline |
| `--profile={advisor\|standard\|classic\|frontier}` | Select execution profile — see `${CLAUDE_PLUGIN_ROOT}/skills/work/references/profile-models.md` (`../work/references/profile-models.md` from this skill's directory). `advisor` always uses the isolated path |
| `--fable-execution` | (frontier only) Run the isolated micro-fix on Fable for a high-value job; implies `--isolate` |

An inline fix runs on whatever model the current session uses, so profiles only matter on the isolated path. `standard`, `classic`, and `frontier` resolve the specialist to its frontmatter model (Opus); `frontier` does not put the micro-fix on Fable unless `--fable-execution` (or `execute_on_fable: true`) is set. The `advisor` profile exists to run execution on Sonnet with the advisor tool, so under `advisor` the skill takes the isolated path even without `--isolate`.

## Choosing the Path

Read the `--profile` flag or the `profile:` config line once, only to choose the path.

- **Inline (default)**: the current session runs steps 1–6 itself. No `Agent()` call and no model resolution.
- **Isolated**: taken when `$ARGUMENTS` contains `--isolate` or `--fable-execution`, or the profile is `advisor`. Resolve the model below, then dispatch.

The scope guard, test-first reproduction, verification loop, shard, staging, and commit rules are identical on both paths.

## Isolated execution (`--isolate`)

### Profile Resolution (pre-dispatch)

Before the `Agent()` dispatch, resolve `PROFILE`:

1. **Flag**: if `$ARGUMENTS` contains `--profile=<value>`, set `PROFILE = <value>`. Valid: `advisor`, `standard`, `classic`, `frontier`. Invalid → warn and fall back to `frontier`.
2. **Config**: else read `knowzcode/knowzcode_orchestration.md` for the `^profile:\s*(\S+)` line. Use that value if valid; else `frontier`.
3. **Default**: if the config file is absent or the line is missing, `PROFILE = "frontier"`.
4. **Advisor detection** (only when `PROFILE == "advisor"`):
   - If the advisor tool is unavailable on this host (experimental betas disabled, or host routed off the direct Anthropic API) → fall back to `standard`, announce the host-capability reason. The fix still runs isolated if `--isolate` was passed; otherwise it runs inline.
   - Otherwise proceed with `advisor`.
5. **Fable execution**: default `EXECUTE_ON_FABLE = false` and `FABLE_PLAN = false` (so both are bound for the `MODEL_FOR` call below; a micro-fix has no planning role). Only when `PROFILE == "frontier"`: set `EXECUTE_ON_FABLE = true` if `$ARGUMENTS` contains `--fable-execution`, else read `execute_on_fable:` from `knowzcode/knowzcode_orchestration.md` (default `false`). If `EXECUTE_ON_FABLE == true` AND Fable is unavailable on this host (for example Bedrock/Vertex/Foundry/custom routing) → downgrade `EXECUTE_ON_FABLE = false` and announce.

`MODEL_FOR(agent_name, PROFILE, EXECUTE_ON_FABLE, FABLE_PLAN)` in `${CLAUDE_PLUGIN_ROOT}/skills/work/references/profile-models.md` (`../work/references/profile-models.md` from this skill's directory) is the single source of truth for the resulting model.

### Dispatch

Delegate to the **knowzcode:microfix-specialist** agent via `Agent()` (`Task` is only a compatibility alias on older releases).

Resolve two spawn-time values:

- `MODEL_OVERRIDE` = `MODEL_FOR("microfix-specialist", PROFILE, EXECUTE_ON_FABLE, FABLE_PLAN)` — a model alias or null. Include `model: <MODEL_OVERRIDE>` in `Agent()` parameters when non-null; omit it entirely otherwise.
- `ADVISOR_GUIDANCE` = the Advisor Guidance block from `${CLAUDE_PLUGIN_ROOT}/skills/work/references/spawn-prompts.md` (`../work/references/spawn-prompts.md` from this skill's directory) if `PROFILE == "advisor"` AND `MODEL_OVERRIDE == "sonnet"`; otherwise an empty string.

`Agent()` parameters:
- `subagent_type`: `"knowzcode:microfix-specialist"`
- `model`: `<MODEL_OVERRIDE>` — included only when `MODEL_OVERRIDE` is non-null; omit the parameter otherwise (agent frontmatter default applies)
- `prompt`: Task-specific context only (role definition is auto-loaded from `${CLAUDE_PLUGIN_ROOT}/agents/microfix-specialist.md` (`../../agents/microfix-specialist.md` from this skill's directory)):
  > **Target**: {target file or NodeID}
  > **Fix summary**: {summary}
  > Validate scope, reproduce the bug with a failing test first (or record why that is impractical), implement the minimal fix, run the verification loop until the relevant tests and linters pass, write the `microfix` journal shard, stage by explicit path, and commit.
  > {advisor_guidance}   ← resolves to `ADVISOR_GUIDANCE` (the full block when advisor, else empty)
- `description`: `"Micro-fix: {summary}"`

If a Fable spawn is rejected at runtime (no Fable entitlement, a zero-data-retention org, or an older Claude Code that does not recognize the alias), re-spawn with `model: "opus"` and continue.

The child inherits the session's effective permission policy and its definition's tool restrictions. Do not pass a per-call permission `mode`, and never request `bypassPermissions` or `--dangerously-skip-permissions` for a micro-fix.

When the specialist returns, check that its report names the tests that ran and passed before telling the user the fix is done.

> **Note:** Micro-fixes never use Agent Teams; the coordination overhead is not justified for a single-file, <50 line change. The default is inline work in the current session; `--isolate` adds exactly one subagent. The profile affects model choice and guidance injection on the isolated path only.

## Related Skills

- `/knowzcode:work` — Full workflow for multi-file or >50 line changes
- `/knowzcode:explore` — Research before deciding on a fix approach
- `/knowzcode:audit` — Read-only scan to find issues
