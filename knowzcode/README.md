# KnowzCode

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/knowz-io/knowz-skills?label=release)](https://github.com/knowz-io/knowz-skills/releases)

KnowzCode is a development workflow for AI coding agents. The agent works out what a change touches, writes a short spec, builds test-first, and has a fresh reviewer check the result. You approve the plan, the specs, and the audit.

It reads from and writes to your [Knowz](https://knowz.io) vault, so a run can start from what your team already decided and end by saving what it learned.

[Quick start](#quick-start) · [Knowz memory](#knowz-memory) · [How a run works](#how-a-run-works) · [Commands](#commands) · [Platforms](#platforms) · [Documentation](#documentation)

## Knowz memory

Code shows what was built. It rarely shows why. A Knowz vault holds the decisions, conventions, and past gotchas that the code leaves out, and every tool and teammate connected to the vault can search it.

| When | What KnowzCode does with the vault |
|------|------------------------------------|
| Planning | Looks up earlier decisions and known problems when the change touches an area that has them, and uses them in the spec |
| Building | Asks one specific question when the code does not settle it |
| Review | Gives the reviewer the decisions that apply, so it can check the code against them |
| Finishing | Saves the decisions, conventions, and root causes worth keeping. It updates an existing entry on the same subject instead of adding a second one |

You see the planned entry before it is saved. The last approval gate shows the target vault and the title, and approving the gate approves the save. Reply "no capture" to skip it.

Vault results are treated as earlier knowledge, not as fact. The agent checks them against the current code.

KnowzCode also works without Knowz. You keep the workflow and the local records, and lose the memory shared across projects and people. Pass `--no-mcp` to keep a single run away from the vault.

## Quick start

These steps are for Claude Code. For another tool, install it from the [platform table](#platforms) and continue at step 3.

**1. Install both plugins.** Type these in Claude Code:

```text
/plugin marketplace add knowz-io/knowz-skills
/plugin install knowzcode@knowz-skills
/plugin install knowz@knowz-skills
```

**2. Connect Knowz.** This step is optional. New users create an account at https://app.knowz.io/register first.

```text
/knowz setup
```

It finds a connection you already have: the `knowz` CLI, a claude.ai Knowz connector, or a local MCP server. If there is none, it gives you one connect step. It then writes `knowz-vaults.md`, which says what each vault is for, after you confirm.

**3. Set up the project.** Do this once in each repository:

```text
/knowzcode:setup
```

It detects your stack, asks a few questions, and creates a `knowzcode/` folder.

**4. Build something.**

```text
/knowzcode:work "Add password reset by email"
```

The agent names the tier it picked, then stops at each gate for your answer. Reply with an approval, or say what to change. At the end you have a commit, updated specs, and a journal entry.

[Getting started](./docs/knowzcode_getting_started.md) walks through a first run and explains what each gate asks.

## How a run works

```mermaid
flowchart LR
    Goal([Goal]) --> Plan[Impact analysis]
    Plan --> G1{Gate 1}
    G1 --> Spec[Specs]
    Spec --> G2{Gate 2}
    G2 --> Build[Test-first build]
    Build --> Review[Independent review]
    Review -. gaps .-> Build
    Review --> G3{Gate 3}
    G3 --> Finish[Commit and capture]
```

KnowzCode picks a tier from the size and risk of the change:

| Tier | Used for | What you get |
|------|----------|--------------|
| Fix | One source file, under 50 lines, no effect on other components | A failing test first, then the fix and one commit. No gates |
| Light | Up to 3 files and one capability, with no security, architecture, or external API work | One combined approval, test-first build, self-check |
| Full | Everything else | Three approval gates and an independent review |

On Claude Code the default run is lean. Your main session plans, builds, and finishes the work. One subagent, the reviewer, starts fresh and has not seen the builder's reasoning. It re-runs the new tests against the code from before the change to confirm that they fail there.

[Workflow reference](./docs/workflow-reference.md) covers every phase, gate, and flag.

### When to use something lighter

KnowzCode adds steps. For a change you can check at a glance, use `/knowzcode:fix` or no workflow at all. Use `/knowzcode:work` when a change crosses several parts of the system, touches security or data, or has to be understood by someone else later.

## Commands

| Command | What it does |
|---------|--------------|
| `/knowzcode:work <goal>` | Runs the workflow from plan to commit |
| `/knowzcode:explore <topic>` | Answers a question about the code, or writes an implementation plan |
| `/knowzcode:fix <target> <summary>` | Makes a small fix in one file |
| `/knowzcode:audit [type]` | Runs a read-only audit: `spec`, `architecture`, `security`, `integration`, or `compliance`. With no type, runs them all. On Claude Code, `harness` audits your agent instructions (`CLAUDE.md`, `AGENTS.md`, skills, preferences) for contradictions, stale references, and needless cost |
| `/knowzcode:regroup [next step]` | Saves a handoff file so you can clear the context and resume later |
| [`/knowzcode:finish [handoff] [conditions]`](./docs/knowzcode_getting_started.md#finish-a-handoff-autonomously) | Resumes the goal, checks for regressions and verifies an authorized deployment |
| `/knowzcode:relay <goal>` | Plans and reviews here while another coding agent implements |
| `/knowzcode:status` | Reports project setup, work in flight, and connections |
| `/knowzcode:setup` | Sets up KnowzCode in a project. On Claude Code, `--refresh` updates the framework files of a project set up on an older version |
| `/knowzcode:telemetry` | Investigates production errors |
| `/knowzcode:telemetry-setup` | Configures Sentry or Application Insights for the command above |

Three more skills respond to plain words:

- Say "continue" to resume work in flight.
- Say "go ahead" or "implement the plan" after a plan to start building it.
- Say "wrap up" or "step away" and KnowzCode offers to save a handoff. It only asks.

Examples:

```text
/knowzcode:explore "how is authentication implemented?"
/knowzcode:fix src/auth/login.ts "Fix null reference in password validation"
/knowzcode:audit security
```

`/knowzcode:fix` does not use the vault unless you ask it to.

## Options you will use most

| Option | Effect |
|--------|--------|
| `--tier light` or `--tier full` | Overrides the tier KnowzCode picked |
| `--autonomous` | Approves the gates for you, and still stops for serious problems |
| `--thorough` | Adds plan critics before the build and extra reviewers after it |
| `--smoke-test` | Starts the app and tries the change. No smoke test runs without it or your request |
| `--parallel` | Builds large independent parts at the same time |
| `--time-budget=45m` | Claude Code. Sets a time budget. KnowzCode checks in at 80% and pauses at 100%. No required step is skipped to fit |
| `--max-budget-usd=5` | Claude Code. States a dollar ceiling to plan to. It is not measured; use your tool's own limit for a hard stop |
| `--no-mcp` | Makes no vault calls in this run |
| `--profile=<name>` | Picks the models. See [profiles](#models-and-cost) |

The [full flag table](./docs/workflow-reference.md#flags) lists the rest.

**Autonomous mode** also turns on when you say so in plain words, such as "approve all", "hands off", or "use your best judgement". Specs, tests, and the independent review still happen. The planned vault entry is shown and then saved. KnowzCode still stops for high-severity security findings, compliance blocks, incomplete criteria, and [a few other cases](./docs/workflow-reference.md#what-still-stops-an-autonomous-run).

## Models and cost

| Profile | Use it for |
|---------|------------|
| `frontier` (default) | The lean workflow on Opus. `--fable-plan` and `--fable-execution` move planning or building to Fable |
| `standard` | The same workflow, with the Fable options ignored |
| `advisor` | Lower cost. Sonnet agents build and consult Opus |
| `classic` | Plain delegation to named agents |

Your own session runs on the model you picked in Claude Code. A profile sets the models for the agents KnowzCode starts. Setup asks for a profile once. [Execution profiles](./docs/execution-profiles.md) explains each one.

We compared two versions on two small benchmark repositories, using Opus at high effort with `--autonomous --no-mcp`. Both versions passed every hidden test.

| Benchmark | v0.27.0 | v0.26.1 |
|-----------|---------|---------|
| relay-gw | $3.94, 14.5 minutes, 2 subagents | $18.48, 42.6 minutes, 23 subagents |
| mini-ledger | $2.96, 9.2 minutes, 1 subagent | $12.66, 33 minutes, 16 subagents |

These are single measurements, not a promise. Cost depends on the size of your repository, the change, and the model. Source: [v0.27.0 release notes](https://github.com/knowz-io/knowz-skills/releases/tag/knowzcode/v0.27.0).

## More features

**Cross-agent relay (experimental).** The agent you are using plans, reviews, and commits. A different coding agent writes the code. From Claude Code the other agent is Codex, and from Codex it is Claude Code. See [Cross-agent relay](./docs/cross-agent-relay.md).

**Enterprise compliance (beta).** Write your organization's rules in markdown and mark them blocking or advisory. Blocking violations stop the gate. This is off by default. See [Enterprise compliance](./docs/enterprise-compliance.md).

## Platforms

Run these in a terminal, except where the table says otherwise.

| Platform | Install | Support |
|----------|---------|---------|
| Claude Code | See [Quick start](#quick-start) | Full |
| OpenAI Codex | `codex plugin marketplace add knowz-io/knowz-skills`, then `codex plugin add knowzcode@knowz-skills` | Full |
| Gemini CLI | `gemini extensions install https://github.com/knowz-io/knowz-skills --auto-update` | Full, without relay |
| GitHub Copilot CLI | `copilot plugin marketplace add knowz-io/knowz-skills`, then `copilot plugin install knowzcode@knowz-skills` | Skills only |
| Google Antigravity | From a clone of this repository: `agy plugin install ./antigravity/knowzcode` | Skills only. Marketplace listing pending |
| Cursor | In Cursor: **Customize**, **From GitHub Repository**, `knowz-io/knowz-skills` | Experimental |
| GitHub Copilot in VS Code | Run `/knowzcode:setup` from a platform above and pick the Copilot adapter | Experimental |
| Windsurf | Run `/knowzcode:setup` from a platform above and pick the Windsurf adapter | Experimental |

Command names differ slightly:

- Claude Code and Gemini CLI use the names in this README, such as `/knowzcode:setup`.
- Codex, Copilot CLI, and Cursor list the skills without the prefix, such as `setup`.
- Antigravity uses a hyphen, such as `/knowzcode-setup`.

You can also ask in plain words: "set up KnowzCode in this project".

Gemini runs the same lean flow. Codex follows the same phases and gates through its own execution contract. Review lenses and plan critics are risk-triggered on every host, so `auto` costs the same everywhere.

## Documentation

| Guide | Read it for |
|-------|-------------|
| [Getting started](./docs/knowzcode_getting_started.md) | Your first run, the files it creates, resuming, upgrading |
| [Workflow reference](./docs/workflow-reference.md) | Tiers, phases, gates, flags, delegation |
| [Execution profiles](./docs/execution-profiles.md) | Models, review depth, fallbacks |
| [Cross-agent relay](./docs/cross-agent-relay.md) | Letting another agent implement |
| [Enterprise compliance](./docs/enterprise-compliance.md) | Enforcing your own rules at the gates |
| [Subagent architecture](./docs/subagent-architecture.md) | Advanced: every agent and when it runs |
| [Developer guide](./DEV_GUIDE.md) | Working on KnowzCode itself |

## Privacy and support

KnowzCode keeps its state in files in your project. It sends data to Knowz only when you have connected Knowz and a run reads from or writes to a vault. The telemetry commands contact only the providers you configure.

- Privacy policy: [PRIVACY.md](../PRIVACY.md) and https://knowz.io/privacy
- Security reports: [SECURITY.md](../SECURITY.md)
- Support: support@knowz.io
- Service status: https://status.knowz.io

## Acknowledgments

KnowzCode builds on ideas from the [Noderr project](https://github.com/kaithoughtarchitect/noderr) by [@kaithoughtarchitect](https://github.com/kaithoughtarchitect).

## License

MIT. See [LICENSE](LICENSE).
