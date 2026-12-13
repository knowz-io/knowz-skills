---
name: continue
description: "Detect continuation intent and resume active Workstream workflow or latest KnowzCode handoff. Triggers when user says continue, keep going, resume, resume handoff, or similar continuation intent"
user-invocable: false
---

# Continue Skill

**Purpose**: Detect when user wants to continue work and resume the active Workstream with proper context restoration.

## Trigger Patterns

Activate when user message matches ANY of these patterns:
- "continue"
- "keep going"
- "resume"
- "carry on"
- "next"
- "continue with this"
- "let's continue"
- "keep working"
- "resume handoff"
- "continue from handoff"
- "pick this back up"

**Context Requirements**:
- Must be in a KnowzCode-initialized project (knowzcode/ directory exists)
- Should NOT trigger if user is clearly giving new instructions
- Should NOT trigger during explicit command execution

## When NOT to Trigger

- User is giving specific new instructions
- User is asking a question
- Already executing a /knowzcode:* command
- knowzcode/ directory doesn't exist

## Skill Behavior

When triggered:

### Step 0: Check Local Handoffs

List `knowzcode/handoffs/*.md` metadata before choosing a resume target; read only the explicitly selected or newest candidate.

- If the user supplied a handoff path or slug, load that handoff.
- If no explicit path was supplied, find the newest handoff by filename timestamp.
- If the newest handoff points to an active Workstream, use it to supplement the Workstream context.
- If there are no handoffs, continue with active Workstream discovery.

Handoffs are local operational state. Do not search Knowz vaults for workflow handoffs.

### Step 0.5: Measure Live State

A handoff is a snapshot; the repository is the truth. When a handoff was selected, re-run the three commands regroup recorded and compare them with the handoff's `**Branch:**`, `**Commit:**`, and `## Dirty Files`:

```bash
git branch --show-current
git rev-parse --short HEAD
git status --short
```

- If all three match, continue silently.
- If any differ, report each mismatch in one line (`Branch: handoff {x} → live {y}`) before resuming, and trust the live result. Re-check any handoff claim that depends on the stale value — file references, line numbers, "clean tree", "no code changed" — against the working tree before acting on it.
- Never switch branches, reset, stash, or discard changes to make the repository match the handoff.

### Step 1: Find Active Workstream

Derive active Workstreams from the journal tree and local session files — do not rely on `knowzcode_tracker.md` `[WIP]` rows; the tracker is a frozen archive.

- Glob `knowzcode/journal/*/*/` (excluding the `ungrouped` folder, which holds standalone events) — a Workstream is active when its folder has no `*-arc-completion-*.md` and no `*-workgroup-abandoned-*.md` shard
- Glob `knowzcode/workgroups/*.md` — a local session file marked `Status: Active` confirms the same Workstream (gitignored, may be absent)
- Prefer the Workstream named by the selected handoff when one exists
- Read only the shards in the chosen Workstream's folder; do not load closed Workstream history

- **One active Workstream**: Use it automatically
- **Multiple active**: Present options to user
- **None active**: Inform user and suggest `/knowzcode:work`
- **Handoff with WorkGroupID: none**: Present the handoff context and suggest `/knowzcode:work` if the user wants to convert it into a formal workflow

### Step 2: Load Workstream Context

Read `knowzcode/workgroups/{WorkstreamID}.md` to determine:
- Current phase
- Primary goal
- Change Set
- Outstanding todos
- **Run Budget**: If the Workstream file has a `**Run Budget**` line (and, after a budget pause, a `**Paused**: budget` line), read `${CLAUDE_PLUGIN_ROOT}/skills/work/references/run-budget.md` (`../work/references/run-budget.md` from this skill's directory). Take a new budget from the user's words if they gave one and restart the clock; otherwise ask whether the recorded budget still applies. Remove the `**Paused**` line when work resumes.
- **Autonomous Mode**: If the Workstream file contains `**Autonomous Mode**: Active`, restore `AUTONOMOUS_MODE = true` and announce: `> **Autonomous Mode: RESTORED** — continuing with auto-approved gates.`
- **Orchestration Config**: Search only keys needed by the remaining phase. Restore builder caps for unfinished implementation, MCP/TTL only for a pending context/capture action, specialists only when an outstanding task names them, and `context_efficiency` caps/lease/result settings when lineage is present. Read `relay*` values only when the Workstream has a `## Relay` section. Defaults apply when a needed key is absent. Relay state records the already-resolved host and target; configuration must not re-resolve or change them during continuation.

If a handoff was selected in Step 0, also parse:
- `## Goal`
- `## Current State`
- `## Next Step`
- `## References`
- `## Durable Learning Candidates`

Use the handoff as the freshest record of intent; where it disagrees with the live git state measured in Step 0.5, the live state wins. Do not run `cmd:` references automatically; treat them as suggested commands only.

### Step 2.5: Relay Detection

If the Workstream file contains a `## Relay` section, read both:

- `knowzcode/workgroups/{wgid}-relay/state.md` — authoritative state
- `${CLAUDE_PLUGIN_ROOT}/skills/work/references/relay-execution.md` (`../work/references/relay-execution.md` from this skill's directory) — provider-neutral state machine and target adapters

Resume the recorded relay instead of entering native Phase 2A. Do not infer a new target from the current prompt or current project configuration: the state file's host/target pair is fixed for the Workstream.

#### Schema 2

Parse and validate these fields:

```text
Schema: 2
Host: claude|codex
Target: claude|codex
State: INIT|PLANNED|TARGET_IMPLEMENTING|TARGET_FAILED|TARGET_DONE|
       REVIEWING|FIX_ROUND|HOST_TAKEOVER|FINALIZING|DONE|ABORTED
Session ID: provider thread/session identifier
```

Also restore Round, Max Fix Rounds, target-specific model/effort/permission or sandbox settings, Branch, checkpoints, and artifact paths. Reject malformed schema-2 state, a same-host pair, or a host that does not match the active supported platform; report the mismatch and stop rather than silently reversing it. Gemini is native-only and must not resume a cross-agent relay.

#### Legacy schema-1 compatibility

When `Schema` is absent and `Mode: codex` is present, interpret the state in memory as `Host: claude`, `Target: codex`, map `Thread ID` to `Session ID`, and map states as follows:

| Legacy state | Schema-2 meaning |
|--------------|------------------|
| `INIT` | `INIT` |
| `PLANNED` | `PLANNED` |
| `CODEX_IMPLEMENTING` | `TARGET_IMPLEMENTING` |
| `CODEX_FAILED` | `TARGET_FAILED` |
| `CODEX_DONE` | `TARGET_DONE` |
| `REVIEWING` | `REVIEWING` |
| `FIX_ROUND` | `FIX_ROUND` |
| `CLAUDE_TAKEOVER` | `HOST_TAKEOVER` |
| `FINALIZING` | `FINALIZING` |
| `DONE` | `DONE` |
| `ABORTED` | `ABORTED` |

Continue recognizing legacy `codex-log-r{N}.jsonl`, `codex-last-r{N}.md`, and `codex-err-r{N}.log` artifacts. Do not rewrite a legacy state file merely because it was read. After the next successful state transition, persist it as schema 2 with `Host: claude`, `Target: codex`, role-based state, `Session ID`, and target-qualified artifact names; update the Workstream snapshot at the same time.

#### Dead-process reconciliation

After a context clear, a recorded `TARGET_IMPLEMENTING` subprocess is no longer assumed live. Dispatch evidence checks through the recorded target adapter:

- Codex target: require the round JSONL completion event and target final-message artifact described by the Codex adapter.
- Claude target: require a final stream-JSON `result` with `subtype: success` and the target final-message artifact described by the Claude adapter.

Complete evidence maps to `TARGET_DONE` and the host commits the missing checkpoint if necessary. Incomplete or unsuccessful evidence maps to `TARGET_FAILED`: attempt the one provider-specific resume allowed by the relay protocol using the persisted Session ID, then enter `HOST_TAKEOVER` if resume fails or the retry is exhausted. Never apply Codex JSONL selectors, `$CODEX_HOME` recovery, or `codex exec resume` to a Claude target. All non-running states resume exactly where schema 2 says.

Include a relay line in the Step 4 status block:

`**Relay**: {host} → {target} — {state}, round {n}, session {session_id|pending}{legacy marker}`

Use ` (legacy schema 1)` as the marker when the compatibility mapping is active.

### Step 3: Resume at Current Phase

Read only Sections 1-2 plus the detected phase/gate subsection of `knowzcode/knowzcode_loop.md`; load failure, abandonment, or finalization sections only when that path is active. Then resume at the detected phase. Do not reload completed phase guidance.

#### Parallel Mode Detection

If the Workstream file contains a `## Current Stage` section (instead of `Current Phase`):
- This is a **parallel-mode Workstream**
- Read the per-NodeID phase table to determine what's in progress
- Restore any `knowzcode.agent-lineage/v1` records and validate role, scope, spec, checkpoint, model/effort, tools, permissions, sensitivity, lease, and transcript availability before dispatch.
- Resume a compatible named agent by its recorded handle with a bounded delta. Record an invalidation reason and use the durable capsule when any field is incompatible or the transcript is unavailable.
- Resume only agents appropriate for the current stage:
  - **Stage 0/1**: analyst and architect only when their remaining scopes require them. For a stale context gap, query Knowz directly as `/knowzcode:work` Step 3.6 describes.
  - **Stage 2**: builders for ready unfinished scopes; a reviewer only after its implementation checkpoint, always independent from builder lineage.
  - **Stage 3**: closer only.
- Builder and reviewer handles persist through compatible gap loops; do not respawn per iteration.
- Announce: `**Resuming Parallel Work** — Stage {N}: {description}`

If resuming mid-Stage-2 (e.g., builder was implementing, reviewer had started auditing):
- Read the per-NodeID status table to determine which NodeIDs need builders and which need reviewer
- Carry forward existing context by reading the Workstream file

#### Sequential Mode Detection

If the Workstream file contains `Current Phase:` (standard format):
- This is a **sequential-mode Workstream**
- Plan only the **remaining** phases (record them in the Workstream file), not completed ones:

| Detected Phase | Remaining Work |
|----------------|----------------|
| 1A | All phases (1A → 1B → 2A → 2B → 3) |
| 1B | Specs + implementation + audit + finalization |
| 2A | Implementation + audit + finalization |
| 2B | Audit + finalization |
| 3 | Finalization only |

**Set up execution mode** — continue in the mode the Workstream file records (`**Execution Mode**`), unless the user asks for another. For `Lean`, or when no mode is recorded and no agent lineage exists, do the remaining phases yourself as `/knowzcode:work` Lean Flow describes: plan and build inline, dispatch one fresh `knowzcode:reviewer` at Phase 2B (never a resumed builder lineage), and finalize inline. For a delegated Workstream, use the same `local -> resume -> inherited -> fresh capsule -> coordinated team` router as `/knowzcode:work` and resume compatible named agents one phase at a time. A skill with `context: fork` is not conversation inheritance.

Reconstruct a coordinated team only when the remaining work still has at least two active peers that require a shared task graph or direct messaging and Agent Teams is configured/callable. Before the first teammate spawn, require that the user requested teammates/Team mode for this continuation or obtain current-run confirmation; a prior Team and environment configuration are not approval for a new session. The first teammate spawn forms a new session-derived team; prior in-process teammates and their team identity are not resumable. If teammate spawning is unavailable, record `CAPABILITY_FALLBACK` and use named agents without reducing TDD, quality gates, capture, security, or compliance. Request graceful teammate shutdown when done; runtime cleanup is automatic.

Follow the same gates, test-first rule, gap loop, and (when delegated) spawn packets as `/knowzcode:work`. The test-first baseline is the Pre-Implementation Commit recorded in the Workstream file.

### Step 4: Present Status

```markdown
## Resuming Workstream: {wgid}

**Goal**: {primary goal}
**Phase**: {current phase}
**NodeIDs**: {list}

**Outstanding Todos**:
{list from Workstream file}

Continuing from where we left off...
```

Then proceed with the appropriate phase using the same agents as `/knowzcode:work`.

## Related Skills

- `/knowzcode:work` — Start a new Workstream (if nothing to continue)
- `/knowzcode:status` — Check current project state
