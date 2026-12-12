# Execution Profiles

A profile decides which models do the work on Claude Code. On other platforms the setting is stored but has no effect on models.

`/knowzcode:setup` asks for a profile once and saves it. If none is set, the first `/knowzcode:work` asks.

| Profile | Use it when | How it runs | Needs |
|---------|-------------|-------------|-------|
| `frontier` (default) | You want the normal workflow | Lean, on Opus. Fable only if you ask for it | Any provider. The Fable options need the direct Anthropic API or Claude Platform on AWS |
| `standard` | You want the same workflow with Fable ruled out | Lean, on each agent's default model, mostly Opus | Any provider |
| `advisor` | Lower cost matters more than the strongest builder | Sonnet agents build and review, and consult Opus | Claude Code v2.1.100 or later, and the direct Anthropic API |
| `classic` | You want plain, predictable delegation | Named agents, with no shared conversation | Nothing extra |

Lean means your session plans, builds, and finishes the work, and one fresh reviewer checks it. [When work is delegated](./workflow-reference.md#when-work-is-delegated) lists the exceptions.

Your own session always runs on the model you picked in Claude Code. A profile only changes the agents that KnowzCode starts.

## Choose a profile

Set it for the project in `knowzcode/knowzcode_orchestration.md`:

```yaml
profile: frontier    # or: standard, advisor, classic
fable_plan: false    # true = plan and write specs on Fable (frontier only)
```

Or set it for one run:

```text
/knowzcode:work "build X" --profile=advisor
/knowzcode:work "redesign the auth flow" --fable-plan
/knowzcode:audit --agents --profile=standard
```

A default audit runs in your session, so a profile affects it only with `--agents`.

To go back to the default, delete the `profile:` line. `teams` is an old name for `standard` and still works. It does not turn on Agent Teams.

## Fable options

`frontier` uses Fable only when you ask:

| Option | Setting | What moves to Fable |
|--------|---------|---------------------|
| `--fable-plan` | `fable_plan: true` | analyst, architect, plan-validator, simplicity-critic |
| `--fable-execution` | `execute_on_fable: true` | builder, closer, smoke-tester, frontend-designer, microfix-specialist, knowledge-migrator, update-coordinator |

Use `--fable-plan` when the design is unclear or the architecture is the hard part. The reviewer and the review lenses never run on Fable.

## Review depth

Review depth is separate from the profile. These settings are in the same file.

| Setting | `auto` (default) on Claude Code | For more |
|---------|--------------------------------|----------|
| `review_lenses` | Adds the migrations lens when the diff touches a database schema, SQL, ORM models, migrations, or row-level security. The reviewer covers the rest | `all`, `--thorough`, or `--lenses=<list>` |
| `spec_critics` | Runs both plan critics when the Change Set has three or more NodeIDs, or under `advisor` | `all`, `--thorough`, or `--spec-critics` |

Both settings also accept `off`. An older settings file that says `auto` gets this behavior without an edit. On Codex and Gemini, `auto` still means every matching lens and the critics on every full run.

## Cost

Two things drive cost: how many agents run, and on which model. That is why the default run starts one agent. The README has [measured numbers and their conditions](../README.md#models-and-cost).

To spend less:

- Use `/knowzcode:fix` for a small change, or `--tier light` when you can check the result yourself.
- Leave out `--thorough` unless the change is high-stakes.
- Try `advisor`, and compare the results on your own code.

## Models by agent

| Agents | `advisor` | Other profiles |
|--------|-----------|----------------|
| analyst, architect, plan-validator, simplicity-critic, security-officer, enterprise-enforcer | Opus | Opus |
| builder, reviewer, closer, smoke-tester, microfix-specialist, frontend-designer, and all review lenses | **Sonnet** | Opus |
| code-explorer, handoff-builder, knowledge-liaison, project-advisor, spec-validator-fixer, test-advisor | Sonnet | Sonnet |
| knowledge-migrator, update-coordinator | Opus | Opus |

## When a model is not available

The run continues and tells you what changed:

- `advisor` falls back to `standard` when the advisor tool is not available. This happens on Bedrock, Vertex, and custom endpoints, and when experimental betas are turned off.
- The Fable options fall back to Opus when Fable is not available. Fable also needs an organization with 30-day data retention.

## Conflicts

`advisor` works with `--sequential` and `--subagent`. It does not work with the [cross-agent relay](./cross-agent-relay.md). No profile turns on Agent Teams.

## Parallel builders

The `context_efficiency` block in the same file applies only when two or more builders write at the same time. It keeps them out of each other's files. It ships with `rollout: off`, and you can leave it that way. Details are in [context_efficiency.md](../knowzcode/context_efficiency.md).
