# Getting Started with KnowzCode

This guide covers your first run, the files it creates, and how to resume or upgrade. To install, follow the [quick start](../README.md#quick-start). Commands are written as they appear in Claude Code. Other tools [name them slightly differently](../README.md#platforms).

## Set up a project

Run this once in each repository:

```text
/knowzcode:setup
```

Setup reads your project files to find the language, package manager, test command, and build command. Then it asks about:

- the project's name, goal, and architecture style
- your testing, code style, and quality preferences
- the [execution profile](./execution-profiles.md)
- optional parts: builder limits, files for other AI tools, the cross-agent relay, and enterprise compliance

You can skip the project and preference questions and fill in the files later. If Knowz is connected, the last step offers to create `knowz-vaults.md`, which tells KnowzCode which vault to use for what. It holds no credentials, so commit it and your team gets the same routing.

If `knowzcode/` already exists, setup asks what to do:

- **Abort** changes nothing.
- **Refresh** (Claude Code) updates the framework files to the plugin's version, keeps a backup of each one it replaces, and leaves your work and settings alone. See [Upgrading](#upgrading).
- **Merge** adds files that are missing and leaves the rest alone.
- **Overwrite** resets the framework files to the shipped templates. That includes your project, architecture, preference, and settings files. It keeps your specs, journal, Workstream files, and handoffs. Commit first, so you can bring your edits back.

## Your first run

Pick a small feature that has tests nearby.

```text
/knowzcode:work "Add password reset by email"
```

Not sure what to build, or how? Start with a question or a plan:

```text
/knowzcode:explore "how do we send email today?"
/knowzcode:explore "plan password reset by email"
```

A question gets an answer in the chat. A planning request also writes `knowzcode/planning/{slug}.md`. Read it, then say "go ahead" to build it.

### What each gate asks

A larger change stops three times. A small one stops once: it shows the change, the spec, and the planned vault entry together.

| Gate | What you see | What to check |
|------|--------------|---------------|
| 1. Change Set | The capabilities and files the change touches, and the risks | Is anything missing? Is anything there that you did not ask for? |
| 2. Specifications | The rules, the interfaces, and the `VERIFY:` criteria | Would you accept the work if exactly these statements were true? |
| 3. Audit results | How many criteria are proven, the test-first result, security findings, gaps found and fixed, and the planned vault entry | Are the open items acceptable? Is the vault entry worth keeping? |

Answer in plain words. "Approved" moves on. Anything else is feedback, and the agent revises and asks again. At the last gate, "no capture" skips the vault entry and keeps everything else.

Gate 2 matters most. The reviewer checks the code against those criteria, so a missing criterion is a check nobody makes. An approved criterion is never dropped or weakened without your recorded decision.

To run without stopping, see [autonomous mode](./workflow-reference.md#autonomous-mode).

## Concepts

**NodeID.** A permanent name for one area of your system, such as `Authentication` or `Checkout`. It names a domain, not a file. Each NodeID has a spec, so the next change to that area starts from what is already written down.

**Spec.** A short file at `knowzcode/specs/{NodeID}.md` with four sections: Rules & Decisions, Interfaces, Verification Criteria, and Debt & Gaps. After the build it is updated to describe what was really built.

**`VERIFY:` criterion.** One testable statement in a spec. For example: `VERIFY: a reset link older than one hour is rejected`.

**Change Set.** All the NodeIDs that have to change together for one goal. For password reset that might be a new `PasswordReset`, plus changes to `Authentication` and `Notifications`.

**Workstream.** One run of the workflow, from goal to commit. Its ID looks like `kc-feat-password-reset-20260115-093045`. The journal entries and commits from the run carry that ID.

**Journal.** One small file for each event, such as a finished Workstream or a fix. Entries are never edited. A correction is a new entry.

## Where things are

| You want | Look at |
|----------|---------|
| What an area does now, and why | `knowzcode/specs/{NodeID}.md` |
| The system as a whole | `knowzcode/knowzcode_architecture.md` |
| Project goals, stack, and standards | `knowzcode/knowzcode_project.md` |
| Your preferences | `knowzcode/user_preferences.md` |
| Plans from `/knowzcode:explore` | `knowzcode/planning/` |
| What happened, and when | `knowzcode/journal/` |
| Known debt | The Debt & Gaps section of each spec |
| Settings | `knowzcode/knowzcode_orchestration.md` |
| The rules the agent follows | `knowzcode/knowzcode_loop.md` |
| Which vault is used for what | `knowz-vaults.md` in the project root |

Commit the `knowzcode/` folder. Its `.gitignore` already leaves out files that belong to one machine or one session: `environment_context.md`, `workgroups/`, `handoffs/`, `.scratch/`, and `*.local.md`.

To see recent history, sort the journal entries by file name. Each name starts with a UTC timestamp:

```bash
ls knowzcode/journal/*/*/*.md | sort -t/ -k5 -r | head
```

Work is still in flight when its journal folder has no `arc-completion` or `workgroup-abandoned` entry. The `ungrouped` folder does not count, because it holds single events such as fixes. `/knowzcode:status` lists the work in flight for you.

## Recovery

**The session ended or the context was cleared.** Say "continue". KnowzCode finds the latest handoff or the Workstream in flight and resumes at the recorded phase. It trusts the current state of git over anything the handoff says. If the run was autonomous, KnowzCode says so and keeps approving the gates. Tell it if you want them back.

**You want to stop now and resume later.** Save a handoff first:

```text
/knowzcode:regroup
```

This writes `knowzcode/handoffs/{date}-{slug}.md` and prints a prompt to paste into a new session. Handoffs are not committed, so they stay on this machine.

**A gate looks wrong.** Say what to change. The agent revises and presents the gate again.

**The agent is blocked.** It shows a Blocker Report with five choices: change the spec, change the approach, split the work, accept a documented gap, or cancel.

**You want to cancel.** Say so. KnowzCode does not reset, revert, or stash your files. It records why the work stopped, marks the Workstream abandoned, and leaves your working tree for you to decide.

**A vault save failed.** The entry is kept in `knowz-pending.md` in the project root. That file is a local queue, so do not commit it. Send the entry later:

```text
/knowz flush
```

**KnowzCode says it is not set up.** Run `/knowzcode:setup`, then check with `/knowzcode:status`.

### Finish a handoff autonomously

When you pause, you can ask for the next session's instructions in the same command.

```text
/knowzcode:regroup Give me an autonomous finish prompt. Deploy to staging only if retries produce one invoice and the old CSV still imports. Leave production alone.
```

Regroup prints the instructions above the usual handoff prompt in one block. It stops there. Paste the block in a fresh session, or invoke the skill directly with the handoff path or slug.

```text
/knowzcode:finish export-retry Deploy to staging only if retries produce one invoice and the old CSV still imports. Leave production alone.
```

The agent checks the goal against the current checkout, tests both conditions and keeps the required reviews. If a check fails, it can fix the problem within scope and retest. If a condition remains uncertain, it holds the affected step and explains why. Deployment needs explicit permission for the target. After deploying, the agent checks the running revision, exercises the workflow and reports what it verified.

## Upgrading

Update the plugin through your tool's plugin manager. Behavior changes arrive with the plugin, and settings you left on `auto` pick up the new meaning.

The files in your project's `knowzcode/` folder are not updated with it. They keep working. To bring them up to date on Claude Code, run `/knowzcode:setup --refresh`. It replaces the framework files, keeps a backup of each one it replaces, and leaves your specs, journal, Workstreams, and settings alone. `/knowzcode:status` tells you when your copy is older than the plugin. On Codex and Gemini, run `/knowzcode:setup` and choose merge to add files a newer version introduced.

Two older files may still be there: `knowzcode_tracker.md` and `knowzcode_log.md`. They are read-only history from before the journal, and nothing writes to them.

If you used a pre-release version that copied commands into `.claude/`, remove only the KnowzCode files from it. That folder also holds your own Claude Code settings, so do not delete the whole folder.
