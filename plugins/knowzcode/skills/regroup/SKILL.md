---
name: regroup
description: "Create a local KnowzCode handoff before clearing context. Use when the user wants to pause, wrap up, step away, clear context, or resume an active Workstream later without losing workflow state."
---
<!-- Packaged Codex mirror of knowzcode/skills/regroup/SKILL.md. Keep behavior in sync with the source skill and platform adapters. -->

# /knowzcode:regroup - Local Workflow Handoff

**Purpose**: Preserve local workflow continuity before the user clears context. Regroup writes operational state to KnowzCode local files. It does not store session handoffs in Knowz vaults.

## Source Of Truth

The paths below are in the KnowzCode source repository and matter only to maintainers; they do not exist in an installed plugin or a user project. The canonical source skill is `knowzcode/skills/regroup/SKILL.md`. Keep these surfaces behaviorally aligned when editing regroup:

- `knowzcode/skills/regroup/SKILL.md`
- `plugins/knowzcode/skills/regroup/SKILL.md`
- `knowzcode/knowzcode/platform_adapters.md`
- `plugins/knowzcode/knowzcode/platform_adapters.md`

Platform-specific frontmatter may differ, but the workflow contract and handoff schema must stay in sync.

## Ownership Boundary

- KnowzCode owns workflow state: active Workstream, phase, branch, dirty files, blockers, next steps, autonomy mode, and resume instructions.
- Knowz owns durable knowledge: decisions, patterns, workarounds, conventions, architecture findings, audit findings, and completion records.
- Do not write the handoff itself to Knowz. If durable learnings are discovered, list them as extraction candidates or route them through the coordinator's `vault-delta` capture or the Knowz plugin's `knowz-save` skill.

## Instructions

### Step 1: Prerequisite Check

Verify this is a KnowzCode project:

1. Check that `knowzcode/` exists.
2. Check for `knowzcode/knowzcode_loop.md`.
3. If missing, stop and suggest `/knowzcode:setup`.

### Step 2: Resolve Workstream

Find the Workstream this handoff belongs to:

1. If the user supplied a Workstream ID or path, use it.
2. Else derive active Workstreams from `knowzcode/journal/*/*/` (excluding the `ungrouped` folder, which holds standalone events) (folders with no `arc-completion` or `workgroup-abandoned` shard), cross-checked against `knowzcode/workgroups/*.md`. Do not read `knowzcode_tracker.md` — it is a frozen archive.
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
- Next step from the user's argument, if supplied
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

### Step 4: Write Handoff File

When native Codex subagent delegation is available and context is large or `full` handoff depth is requested, you may spawn a bounded `worker` loaded with the `handoff-builder` contract from `knowzcode/agent_roles.md` and a concise Session Brief so it verifies live git state and every referenced path on disk before writing the handoff file (never running tests/builds/servers and never writing to Knowz vaults). Otherwise write the handoff file directly.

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
- If the current workflow has the coordinator's `vault-delta` capture active, route candidates through it as `Consider: {candidate}`.
- If no capture path is active, leave candidates in the handoff for Phase 3 capture or explicit the Knowz plugin's `knowz-save` skill.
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
- the Knowz plugin's `knowz-save` skill - Capture durable learnings, not workflow handoffs
