# Workflow Reference

How `/knowzcode:work` runs: tiers, phases, gates, autonomous mode, flags, and delegation. For a first run, read [Getting started](./knowzcode_getting_started.md).

This page describes Claude Code. Gemini runs the same lean flow, and Codex follows the same phases and gates through its own execution contract. Review lenses and plan critics have the same defaults on every host.

## Tiers

| Tier | Conditions | Gates | Independent review |
|------|-----------|-------|--------------------|
| Fix | One source file plus its test. Under 50 lines. No effect on other components. No new dependencies. A test suite you can run | None | No |
| Light | Up to 3 files. One NodeID. Under 200 lines. No architecture change. Nothing security-sensitive, such as auth, payments, or personal data. No external API work | One, combined | No |
| Full | Anything else | Three | Yes |

Fix is its own command, `/knowzcode:fix`. Between Light and Full, KnowzCode picks and tells you. Override it with `--tier light` or `--tier full`, or say "use full".

Light still writes a spec, a journal entry, and tests first. In Light, the agent checks its own work. Use `--tier full` when you want someone else to check it.

## Phases

These are the phases of the Full tier.

| Phase | What happens | Ends with |
|-------|--------------|-----------|
| 1A. Impact analysis | Reads the code the goal touches, its callers, its tests, and anything that mirrors it. Looks up earlier decisions in the vault when they matter. Proposes a Change Set | Gate 1 |
| 1B. Specification | Writes or updates specs in `knowzcode/specs/` | Gate 2, then a commit that holds only the specs |
| 2A. Build | For each `VERIFY:` criterion, writes a failing test, then the code. Then runs the full suite, lint, type check, and build. Nothing is committed yet | Working tree ready for review |
| 2B. Review | A fresh reviewer compares the code with the specs. Confirmed gaps are fixed, starting with a test that reproduces each one | Gate 3 |
| 3. Finish | Updates specs to what was built. Writes one journal entry. Updates the architecture document when NodeIDs changed. Saves one vault entry. Commits the files by explicit path | Final commit |

The specs-only commit matters. It is the baseline for the test-first check.

### The test-first check

The reviewer runs the new tests against the code from before the build. Each criterion gets one result:

- `VERIFIED`: the test fails on the old code and passes on the new code.
- `FAILED`: no test for this new behavior fails on the old code. This counts as a gap.
- `UNVERIFIED (reason)`: the check could not run. It is reported with the reason, and never as a pass.

A test that passes on the old code because it protects existing behavior is listed as a regression guard. It is not a failure.

The reviewer runs again only when the risk calls for it: a high or critical gap, a `FAILED` result, or a fix that changed much more than the reported lines.

## Gates

| Gate | You approve |
|------|-------------|
| 1. Change Set | The NodeIDs, affected files, and risk |
| 2. Specifications | The specs and their `VERIFY:` criteria |
| 3. Audit results | The proven criteria, test-first result, security status, gaps, and planned vault entry |

When the Change Set has one NodeID, gates 1 and 2 may arrive in one message.

Gate 3 shows the target vault and the title of the planned entry. Approving the gate approves the save. Reply "no capture" to skip it. If `knowz-vaults.md` is missing, KnowzCode uses your only vault, or proposes the one whose name and description fit best. When an autonomous run finds several vaults and no clear fit, it queues the entry in `knowz-pending.md` instead of guessing. Either way it suggests `/knowz setup` once.

A `VERIFY:` criterion is never dropped, weakened, or swapped to get past a gate without your recorded decision. The record has the old and the new wording.

## Autonomous mode

Pass `--autonomous` or `--auto`, or say it in plain words in the request or the message before it. Examples: "approve all", "hands off", "don't stop to ask", "I trust your judgement".

Each gate is still shown and then approved for you. All the work still happens, including the independent review in the Full tier. The planned vault entry is shown and then saved, or queued when [the right vault is not clear](#gates).

### What still stops an autonomous run

- A high or critical security finding, or a selected security review that has not reported
- A blocking compliance violation, or a required compliance sign-off that is not met
- Less than half of the criteria proven, or criteria that no finished work covers
- Any criterion that would be dropped, weakened, or swapped
- A `FAILED` test-first result that the fixes did not clear
- A disagreement with the reviewer about a high or critical gap, a criterion, or the test-first result
- A blocker that needs a decision
- More than three failures in one phase, more than three rounds of gap fixes, or three failed smoke tests
- An architecture mismatch that is not simple to resolve
- Open UI design questions, when the frontend designer is active
- A relay agent that is not signed in

## Flags

Flags override the settings in `knowzcode/knowzcode_orchestration.md` for one run.

### Everyday

| Flag | Effect |
|------|--------|
| `--tier light`, `--tier full` | Choose the tier |
| `--autonomous`, `--auto` | Approve gates automatically |
| `--thorough` | Run both plan critics before gate 2 and the review lenses that match the diff, up to the limit of 4 |
| `--smoke-test` | Start the app and test the change during review |
| `--time-budget=<duration>` | Give the run a wall-clock budget, such as `45m` or `2h`. KnowzCode checks in at 80% and pauses at 100%, leaving work you can resume by saying "continue". Claude Code only |
| `--max-budget-usd=<n>` | State a dollar ceiling. KnowzCode plans to it and passes it to every agent, but cannot measure spending. For a hard stop, use your tool's own limit, such as `claude -p --max-budget-usd`. Claude Code only |
| `--no-mcp` | Make no vault calls, through MCP or the CLI |

### Models

| Flag | Effect |
|------|--------|
| `--profile=frontier`, `standard`, `advisor`, or `classic` | Choose the [execution profile](./execution-profiles.md) |
| `--fable-plan` | Plan and write specs on Fable. `frontier` only |
| `--fable-execution` | Build on Fable. `frontier` only |

### Review depth

| Flag | Effect |
|------|--------|
| `--lenses=<list>` | Run these review lenses: `loose-ends`, `errors`, `types`, `migrations`, `instructions`, `comments`, `simplify` |
| `--no-lenses` | Run no lenses. The reviewer still runs |
| `--max-lenses=N` | Limit the number of lenses, 1 to 7. The default is 4 |
| `--spec-critics`, `--spec-critics=<list>` | Run the critics `plan-validator` and `simplicity-critic` before gate 2 |
| `--no-spec-critics` | Skip the critics |
| `--specialists`, `--specialists=<list>` | Add specialists: `security`, `test`, `project` |
| `--no-specialists` | Skip specialists, even if the settings list some |
| `--frontend-designer`, `--no-frontend-designer` | Force the UI designer on or off. By default it runs only when the approved change alters visible UI |
| `--frontend-designer-blocking` | Let high-severity design concerns stop gate 3 |
| `--enterprise-enforcer`, `--no-enterprise-enforcer` | Force the [compliance](./enterprise-compliance.md) agent on or off |

Separate lists with commas and no spaces, for example `--lenses=errors,types`.

### Delegation

| Flag | Effect |
|------|--------|
| `--parallel` | Build independent parts at the same time |
| `--sequential` | Delegate one part at a time |
| `--subagent` | Delegate each phase to a named agent |
| `--workflow` | Run each build wave through the packaged `/knowzcode:build-review` workflow |
| `--max-builders=N` | Limit parallel builders, 1 to 3 |
| `--broad-builders` | Raise that limit to 5, for small independent parts |
| `--builder-node-limit=N` | Limit NodeIDs per parallel builder, 1 or 2 |
| `--no-scanners` | Skip the codebase scan agents |
| `--no-parallel-specs` | Use one agent for all specs |

### Relay

`--relay=`, `--relay-model=`, `--relay-effort=`, and `--relay-max-fix-rounds=` are described in [Cross-agent relay](./cross-agent-relay.md).

### Other commands

| Command | Flags |
|---------|-------|
| `/knowzcode:explore` | `--thorough`, `--spec-critics`, `--no-spec-critics`, `--fable-plan`, `--profile=`, `--no-mcp` |
| `/knowzcode:fix` | `--isolate` runs the fix in a separate agent. Also `--profile=` and `--fable-execution` |
| `/knowzcode:audit` | `harness` (Claude Code) audits your agent instructions instead of your code. `--agents` uses reviewer agents. `--persist` saves the report as one journal entry. Also `--lenses=`, `--no-lenses`, `--no-specialists`, `--profile=`, `--no-mcp` |

An audit is read-only. By default it reads and searches files in your session, runs no tests or agents, and writes nothing.

A budget never removes a required step. Specs, tests written first, the independent review, any review a risk rule or a blocking role calls for, and the journal entry still happen. A run that cannot fit them pauses and says so. Extras you asked for, such as `--thorough` lenses or a smoke test, can be left out and are listed as skipped. On Claude Code, `/knowzcode:setup --refresh` updates the framework files that setup copied into your project and leaves your specs, journal, and settings alone.

## When work is delegated

In the default run your session does the planning and building. KnowzCode hands phases to other agents when:

- you ask for it, in words or with a delegation flag
- the profile is `advisor` or `classic`
- you pass `--fable-plan` or `--fable-execution`
- a [relay](./cross-agent-relay.md) is active
- the change has two or more large parts with no shared files or interfaces
- the rest of the work will not fit in the session's context

Your session still presents every gate and makes every commit. Parallel builders own separate files. Agents do not message each other: they return results to your session, which passes on what the next agent needs.

### Agent Teams

Agent Teams is an experimental Claude Code feature that lets agents message each other. KnowzCode uses it only when you ask for it and at least two agents need to talk while they work. It is never needed for parallel work. Each teammate uses its own context, so it costs more.

Turn it on in Claude Code, not in KnowzCode. See the [Claude Code documentation](https://code.claude.com/docs/en/agent-teams).

## Using the prompts without a plugin

Setup copies the phase prompts to `knowzcode/prompts/`. Any AI tool that can read your files can follow them. Run them in this order, and stop for your approval after 1A, 1B, and 2B:

1. `[LOOP_1A]__Propose_Change_Set.md`
2. `[LOOP_1B]__Draft_Specs.md`
3. `Spec_Verification_Checkpoint.md`, for a Change Set of 10 or more NodeIDs
4. `[LOOP_2A]__Implement_Change_Set.md`
5. `[LOOP_2B]__Verify_Implementation.md`
6. `[LOOP_3]__Finalize_And_Commit.md`

The folder also has single-purpose prompts:

| Prompt | Use it for |
|--------|------------|
| `Execute_Micro_Fix.md` | A fix under 50 lines in one file |
| `Investigate_Codebase.md` | Research before a change |
| `Refactor_Node.md` | Paying down debt listed in a spec |
| `Migrate_Knowledge.md` | Turning existing documents into specs |
