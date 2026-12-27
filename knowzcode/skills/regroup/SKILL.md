---
name: regroup
description: "Create a local KnowzCode handoff before clearing context. Use when the user wants to pause, wrap up, step away, clear context, or resume an active Workstream later without losing workflow state."
user-invocable: true
argument-hint: "[next-step hint]"
---

# Regroup Skill

**Purpose**: Preserve local workflow continuity before the user clears context. Regroup writes operational state to KnowzCode local files. It does not store session handoffs in Knowz vaults.

## Source Of Truth

The paths below are in the KnowzCode source repository and matter only to maintainers; they do not exist in an installed plugin or a user project. This source skill is canonical for the regroup workflow. Keep these surfaces behaviorally aligned when editing regroup:

- `${CLAUDE_PLUGIN_ROOT}/skills/regroup/SKILL.md` (`SKILL.md` from this skill's directory)
- Codex plugin mirror: the regroup skill under the repository's `plugins/knowzcode` package
- `knowzcode/knowzcode/platform_adapters.md`
- `plugins/knowzcode/knowzcode/platform_adapters.md`

Platform-specific frontmatter may differ, but the workflow contract and handoff schema must stay in sync.

## Ownership Boundary

- KnowzCode owns workflow state: active Workstream, phase, branch, dirty files, blockers, next steps, autonomy mode, and resume instructions.
- Knowz owns durable knowledge: decisions, patterns, workarounds, conventions, architecture findings, audit findings, and completion records.
- Do not write the handoff itself to Knowz. If durable learnings are discovered, list them as extraction candidates or route them through the normal KnowzCode knowledge-liaison / `/knowz save` path.

## Instructions

### Step 1: Prerequisite Check

Verify this is a KnowzCode project:

1. Check that `knowzcode/` exists.
2. Check for `knowzcode/knowzcode_loop.md`.
3. If missing, stop and suggest `/knowzcode:setup`.

### Step 2: Resolve Workstream

Find the Workstream this handoff belongs to:

1. If the user supplied a Workstream ID or path, use it.
2. Else derive active Workstreams: glob `knowzcode/journal/*/*/` (excluding the `ungrouped` folder, which holds standalone events) for folders with no `*-arc-completion-*.md` and no `*-workgroup-abandoned-*.md` shard, cross-checked against `knowzcode/workgroups/*.md` session files. Do not read `knowzcode_tracker.md` — it is a frozen archive.
3. If one active Workstream exists, use it.
4. If multiple active Workstreams exist, choose the one clearly referenced by the current session; otherwise ask the user to choose.
5. If none exist, create a standalone handoff with `WorkGroupID: none` and point the user toward `/knowzcode:work` after resume.

Read the selected Workstream file when available:

```text
knowzcode/workgroups/{WorkstreamID}.md
```

### Step 3: Collect Local Resume State

Summarize the current session and local repo state. A request for a future autonomous prompt changes only the report in Step 7. Keep the actual next task and the current session’s autonomy mode separate from that request.

- Original user goal, acceptance criteria, behavior to preserve and any “only if” conditions. Separate user decisions from pending approvals, including deployment targets and limits. Mark unknowns explicitly.
- Current phase
- Last verification results with revision and evidence paths, known regressions, release state and recovery steps where relevant. Do not rerun builds or deploy during regroup.
- Completed work or findings
- Current blockers and unresolved questions
- Next step from `$ARGUMENTS`, if supplied
- Active autonomy mode:
  - `Active` if the user requested autonomous mode, auto-approved gates, hands-off continuation, or the Workstream contains `**Autonomous Mode**: Active`
  - `Inactive` if the Workstream or current session clearly expects manual gates
  - `Unspecified` if there is no clear signal
- Important files, commands, and references
- Current branch, commit, and dirty-file summary from:
  - `git branch --show-current`
  - `git rev-parse --short HEAD`
  - `git status --short`

Include these details in the Session Brief even for a quick handoff. Verify referenced paths on disk and omit secrets, raw transcripts and session IDs.

### Step 4: Write Handoff File (Delegate to `knowzcode:handoff-builder` or Local Fallback)

Prefer delegating disk-verified handoff assembly to the included `knowzcode:handoff-builder` subagent (especially when the session context is large or `full` depth is requested):

```text
Agent(
  subagent_type="knowzcode:handoff-builder",
  description="Build disk-verified session handoff",
  prompt=<Session Brief: mode (quick|full), goal, criteria and user conditions, verification and release evidence, WorkstreamID, Workstream file, current phase, autonomous mode, completed work, verbal decisions, pending approvals, blockers, next step, trap candidates, durable learning candidates, target output path>
)
```

`knowzcode:handoff-builder` verifies live git state (`branch`, `HEAD`, `status --short`) and every referenced path directly on disk before writing the handoff, never runs tests/builds/servers, and never writes to Knowz vaults. If subagent dispatch is unavailable or the user explicitly asks for an inline local handoff, write the file directly using the exact schema below.

Create `knowzcode/handoffs/` if it does not exist.

Write a new file:

```text
knowzcode/handoffs/{YYYYMMDD-HHMM}-{slug}.md
```

Use a 2-5 word kebab-case slug from the goal or Workstream. If a file already exists, append `-2`, `-3`, etc.

Use this schema:

```markdown
# KnowzCode Handoff: {short goal}

**Created:** {ISO timestamp}
**WorkGroupID:** {id or none}
**WorkGroup File:** {path or none}
**Current Phase:** {phase or unknown}
**Autonomous Mode:** {Active|Inactive|Unspecified}
**Branch:** {branch}
**Commit:** {short sha}
**Status:** Active

## Goal
{original outcome, acceptance criteria, behavior to preserve and user conditions}

## Session Summary
{<=100 words}

## Current State
{completed work, verification evidence, release state, decisions vs pending approvals and blockers, <=180 words}

## Next Step
{immediate next actions; <=80 words}

## Dirty Files
{git status --short summary; omit generated noise unless relevant}

## References
- file:{path} | {why useful}
- cmd:{command} | {why useful}
- kz:{knowledge-id} | {title} | {why useful}
- url:{href} | {why useful}

## Durable Learning Candidates
{Only decisions, patterns, workarounds, conventions, architecture findings, audit findings, or completion records that may belong in Knowz. Use "None" if there are no durable learnings.}

## Fresh Context Prompt
Resume this KnowzCode work.

Read:
- {handoff path}
- {Workstream file or "no active Workstream"}
- knowzcode/knowzcode_loop.md

Goal: {goal}
Continue from the saved state. Preserve Autonomous Mode only if the user confirms it in the new session.
```

### Step 5: Link From Workstream

If an active Workstream file exists, append or update a `## Handoffs` section with:

```markdown
- {timestamp}: `knowzcode/handoffs/{file}.md` - {next step summary}
```

Do not rewrite unrelated Workstream content.

### Step 6: Durable Knowledge Extraction

Do not save the whole handoff to Knowz.

For `## Durable Learning Candidates`:

- Include only durable learnings that should survive outside this local workflow.
- Prefer categories already used by KnowzCode capture: Decision, Pattern, Workaround, Performance, Security, Convention, Integration, Scope, Audit, Completion.
- If the current workflow has a knowledge-liaison or writer capture path active, route candidates through that path as `Consider: {candidate}`.
- If no capture path is active, leave candidates in the handoff for Phase 3 capture or explicit `/knowz save`.
- If MCP is unavailable, do not block regroup. The local handoff is the primary artifact.

### Step 7: Report

Report:

```markdown
KnowzCode handoff saved.

Path: {handoff path}
Workstream: {id or none}
Next: {next step}
Autonomous Mode: {Active|Inactive|Unspecified}
```

By default print the saved Fresh Context Prompt for copy/paste. Mention `/knowzcode:finish {handoff path}` separately for autonomous completion in a new session. If the user requests that prompt, read the `finish` skill in **prepare for later** mode and prepend its next-session instructions to the Fresh Context Prompt in one copyable block. Do not execute it here.

## Related Skills

- `/knowzcode:continue` - Load the latest handoff or active Workstream and resume
- `/knowzcode:work` - Start a Workstream if there is no active workflow
- `/knowz save` - Capture durable learnings, not workflow handoffs
