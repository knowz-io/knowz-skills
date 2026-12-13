# Cross-Agent Relay

> **Experimental.** Works from Claude Code and OpenAI Codex.

The agent you are using plans, writes the specs, reviews, and commits. The **other coding agent writes the code**. From Claude Code the other agent is the Codex CLI. From Codex it is the Claude Code CLI.

The other agent runs without a window and does the build phase. Your agent reviews the result at gate 3 and sends back any gaps. After the allowed number of fix rounds, two by default, your agent fixes what is left.

## Before you start

Install and sign in to the other agent's CLI:

- **Codex:** install [Codex](https://developers.openai.com/codex), then run `codex login`.
- **Claude Code:** install [Claude Code](https://code.claude.com/docs/en/setup), then run `claude auth login`.

`/knowzcode:status` shows whether relay is configured. Once it is, status also shows whether the other agent is installed and signed in.

## Start a relay

Hand the work to the other agent:

```text
/knowzcode:relay Add rate limiting to the API
```

Or add it to a normal run:

```text
/knowzcode:work --relay=other Add rate limiting to the API
```

Plain words work too, such as "have Codex implement the approved plan".

To use it for every full run in a project, set `relay: other` in `knowzcode/knowzcode_orchestration.md`.

| `--relay=` value | Meaning |
|------------------|---------|
| `other` or `auto` | The agent you are not using. Works in both directions, so it is the best choice for a shared project |
| `claude` or `codex` | That agent by name. Naming the agent you are already using is an error |
| `none` | No relay for this run |

A flag wins over plain words, and plain words win over the project setting. Without any of them, `/knowzcode:work` does not use a relay.

## When the other agent is not available

- You named it, in a flag or in words: the run stops and tells you how to install it.
- It came from `auto`, `other`, or the project setting: the run says so and builds without the relay.
- It is installed but not signed in: the run always stops and tells you how to sign in. This includes autonomous runs.

## Settings

| Flag | Effect |
|------|--------|
| `--relay-model=` | Model for the other agent |
| `--relay-effort=` | Reasoning effort for the other agent |
| `--relay-max-fix-rounds=N` | Fix rounds before your agent takes over, 1 to 3 |

`knowzcode/knowzcode_orchestration.md` has matching settings for each agent (`relay_codex_*` and `relay_claude_*`), and shared ones: `relay_transport`, `relay_max_fix_rounds`, and `relay_timeout_minutes`.

The time limit defaults to 90 minutes. A healthy run is not killed when it gets there. Your agent checks in first and offers to keep going, interrupt and resume, or stop.

## Safety

- The work happens on its own branch, `kc-relay/{id}`, and never on the default branch. It starts from a clean commit.
- The other agent never commits. Your agent commits each finished round.
- Codex runs in its `workspace-write` sandbox with approval prompts turned off.
- Claude runs in `dontAsk` mode with a limited set of tools, a strict Bash sandbox, and a strict MCP configuration. KnowzCode never asks it to bypass permissions.

## Limits

- Full tier only. A Light run skips the relay and says so.
- It does not work with the `advisor` profile.
- Gemini and the other platforms do not support it.

## Resuming

Relay state is saved in `knowzcode/workgroups/{id}-relay/state.md`. Say "continue" to resume. Runs started with the older v0.20 format still resume.

The full protocol, with transports and failure handling, is in [relay-execution.md](../skills/work/references/relay-execution.md).
