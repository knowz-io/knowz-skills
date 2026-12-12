# fix — Operational Rules

Targeted micro-fix workflow for single-file changes under 50 lines. The current session does the fix inline by default; `--isolate` hands it to `knowzcode:microfix-specialist`. Redirects to `/knowzcode:work` for anything larger.

## Execution Paths

- **Inline (default)**: the lead runs the whole workflow itself. Zero subagent spawns and no model resolution; the profile is read once only to choose the path.
- **Isolated (`--isolate`)**: one `Agent()` call with `subagent_type="knowzcode:microfix-specialist"` (`Task` is the older compatibility alias); Claude loads its role definition (`../../agents/microfix-specialist.md`) automatically. Also taken for `--fable-execution` and whenever the resolved profile is `advisor`, because that profile exists to run execution on Sonnet with the advisor tool.

## Agent Used (isolated path only)

| Agent | Role |
|-------|------|
| `knowzcode:microfix-specialist` | Scope validation, test-first reproduction, implementation, verification loop, `microfix` journal shard, commit |

## Workflow Phases

1. **Scope guard** — verify: ≤1 source file (plus its test file), <50 lines, no ripple effects, no new dependencies, a runnable test suite covers the area
2. **Reproduce first** — use an existing failing test, or write a focused test that fails because of the bug and confirm it fails; if that is impractical (for example a typo in a string no test reads), record why
3. **Implement** — the minimal change, following existing patterns
4. **Verification loop** — run the reproduction test and the relevant unit/integration/E2E tests, fix failures, re-run until all pass; then run the linter
5. **Record and commit** — write one immutable `microfix` shard under `knowzcode/journal/YYYY-MM/<wgid-or-ungrouped>/` with the reproduction, verification evidence, NodeID, and `VERIFY:` line; stage the changed files and shard by explicit path; commit with `fix:` prefix. Never prepend `knowzcode_log.md` or write to `knowzcode_tracker.md` (frozen archives).

"Done" means the relevant tests actually ran and passed in this session. On the isolated path, confirm the specialist's report names them before reporting success.

## Scope Redirect

If any scope criterion fails, or the fix grows past micro-fix scope during the loop, stop and suggest `/knowzcode:work`. If the fix would change a `VERIFY:` line, it is not a micro-fix.

## Profile Resolution (isolated path)

| Source | Priority |
|--------|----------|
| `--profile=<value>` flag | Highest |
| `profile:` in `knowzcode/knowzcode_orchestration.md` | Config fallback |
| Default: `frontier` | Lowest |

The model comes from `MODEL_FOR(agent_name, PROFILE, EXECUTE_ON_FABLE, FABLE_PLAN)` in `../work/references/profile-models.md`; do not hardcode a model at the spawn site. Omit the `model:` parameter when it returns null.

- `advisor`: Sonnet with the advisor-tool guidance block; falls back to `standard` if the advisor tool is unavailable on this host.
- `standard` / `classic` / `frontier`: the specialist's frontmatter model (Opus). `frontier` does not route the micro-fix to Fable.
- `--fable-execution` (or `execute_on_fable: true`) under `frontier`: runs the specialist on Fable for a high-value job, with graceful downgrade to Opus if Fable is unavailable or the spawn is rejected.

## Constraints

- No Agent Teams for micro-fixes
- Never attempt multi-file or >50 LOC fixes; redirect to `/knowzcode:work`
- Do not trigger when the user is asking how to fix something (question) rather than requesting a fix (action)
- Stage by explicit path only; never `git add -A` or `git add .`
- An isolated dispatch inherits the session permission policy and never passes a permission `mode` or requests `bypassPermissions`

## Output Paths

- Journal shard: `knowzcode/journal/YYYY-MM/<wgid-or-ungrouped>/YYYYMMDDTHHMMSSZ-microfix-<shortid>.md`
- Commit: in the project's git history (`fix:` prefix)
- No Workstream file, no specs, no planning documents
