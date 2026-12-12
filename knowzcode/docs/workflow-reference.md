# KnowzCode Workflow Reference

> **Note**: This document describes the KnowzCode orchestration workflow. The orchestration logic is embedded directly in commands (`/knowzcode:work`, `/knowzcode:explore`) rather than implemented as a spawnable agent. This file serves as **reference documentation** for the workflow phases and patterns.

---

## Orchestration Model

### Why Commands ARE the Orchestrator

Claude Code filters out agents that have the `Task` tool to prevent recursive agent spawning. Since effective orchestration requires spawning phase agents, the orchestration logic must live in the **main conversation context** (via commands) rather than in a spawnable agent.

**Architecture:**
```
Main Conversation (Command)    <- Persistent context, acts as orchestrator
├── Load context ONCE
├── SPAWN analyst               -> Impact analysis in isolated context
├── Receive results, update state
├── SPAWN architect              -> Spec drafting in isolated context
├── Receive results, update state
└── ... continue through phases
```

**Key Benefits:**
- Context loaded once, maintained throughout
- Phase agents work in focused, isolated contexts
- No redundant context loading between phases
- Quality gates enforced by persistent orchestrator

---

## Parallel Execution Philosophy

### MANDATORY DEFAULT: Spawn Agents in Parallel

**PARALLEL is the DEFAULT. SEQUENTIAL is the EXCEPTION.**

When spawning multiple agents or performing multiple independent operations, you MUST default to parallel execution. Sequential execution is ONLY permitted when there is an explicit data dependency between operations.

**Core Rules:**

1. **ALWAYS parallelize** when operations have no data dependencies
2. **NEVER serialize** independent agent spawns "for safety" or "simplicity"
3. **Question every sequential call** - if it could be parallel, make it parallel
4. **Issue ALL Task tool calls in a SINGLE response** when spawning multiple agents

### When to Parallelize (ALWAYS unless dependency exists)

| Scenario | Execution | Rationale |
|----------|-----------|-----------|
| Phase 1A discovery agents | **PARALLEL** | All read-only analysis, no conflicts |
| Multiple NodeIDs need spec drafting | **PARALLEL** | Each spec is independent |
| Multiple audit types | **PARALLEL** | Audits are read-only, no conflicts |
| Reading multiple context files | **PARALLEL** | File reads are independent |
| Post-implementation verification checks | **PARALLEL** | Independent read-only checks |

### When Sequential is REQUIRED (Dependency-Gated Only)

Sequential execution is permitted ONLY when:

1. **Output of A is input to B**: The result from agent A is required input for agent B
2. **User approval gate**: User must approve before next phase begins
3. **State mutation dependency**: Agent B reads state that agent A writes

**Examples of REQUIRED Sequential:**
- Phase 1A -> Phase 1B (specs need approved Change Set)
- Phase 1B -> Phase 2A (implementation needs approved specs)
- Phase 2A -> Phase 2B (audit needs completed implementation)

### Parallel Spawning Patterns

#### Pattern 1: Phase 1A - Parallel Discovery

When starting impact analysis, spawn discovery agents simultaneously:

```
# CORRECT - Parallel (DEFAULT behavior)
In a SINGLE response, issue multiple Task tool calls:
  Task #1: SPAWN analyst (impact analysis)
  Task #2: SPAWN reviewer (security assessment, if relevant)
Wait for ALL results
Merge findings into unified Change Set proposal
```

#### Pattern 2: Phase 1B - Multi-NodeID Specification

When drafting specs for a Change Set with multiple NodeIDs:

```
# CORRECT - Batch parallel
In a SINGLE response, issue multiple Task tool calls:
  Task #1: SPAWN architect for NodeID_A
  Task #2: SPAWN architect for NodeID_B
  Task #3: SPAWN architect for NodeID_C
Wait for ALL results
Present all specs for batch approval
```

#### Pattern 3: Phase 2B - Parallel Audit

After implementation, run comprehensive verification:

```
# CORRECT - Parallel verification
In a SINGLE response:
  Task #1: SPAWN reviewer (`VERIFY:` criteria + security + integration check)
Wait for results
Present consolidated audit gate
```

#### Pattern 4: Comprehensive Audit Command

When running `/knowzcode:audit` without arguments:

```
# CORRECT - Spawn reviewer with comprehensive scope
SPAWN reviewer (spec quality + architecture + security + integration)
Wait for results
Present unified audit report
```

### Error Handling in Parallel Execution

If one parallel agent fails while others succeed:
1. Continue with results from successful agents
2. Report partial failure to user
3. Offer to re-spawn ONLY the failed agent
4. Do NOT restart all parallel agents

---

## The Complete Workflow Loop

```
START LOOP (for WorkstreamID)
  |-- Phase 1A - Impact Analysis (loop §3.1)
  |    |-- Delegate to analyst
  |    |-- PAUSE for user approval
  |    |-- If rejected: restart Phase 1A
  |    \-- On approval: open the Workstream session file
  |-- Phase 1B - Specification (loop §3.2)
  |    |-- Delegate to architect
  |    |-- PAUSE for user approval
  |    |-- If rejected: return to Phase 1B
  |    \-- Optional: Run spec verification checkpoint for large Change Sets
  |-- Pre-Implementation Commit (baseline new tests must fail against)
  |-- Phase 2A - Implementation, TDD (loop §3.3)
  |    |-- Delegate to builder
  |    |-- Build, test, verify (scoped verification loop)
  |    |-- If FAILS: fix and re-verify
  |    |-- Repeat until tests pass
  |    \-- Report "implementation complete"
  |-- Phase 2B - Completeness Audit (loop §3.4)
  |    |-- Delegate to reviewer (READ-ONLY audit)
  |    |-- Calculate completion percentage
  |    |-- PAUSE for user decision:
  |    |    |-- If <100%: return to Phase 2A
  |    |    |-- If acceptable: proceed to Phase 3
  |    |    \-- Or modify specs/cancel (a changed VERIFY line needs a recorded user decision)
  |    \-- Quality gate enforced
  |-- Phase 3 - Atomic Finalization (loop §3.5, Steps 7-12)
  |    |-- Delegate to closer
  |    |-- Finalize specs to "as-built", recording any VERIFY delta
  |    |-- Update architecture
  |    |-- Write ARC-completion journal shard
  |    |-- Schedule tech debt
  |    \-- Final commit
  \-- COMPLETE: Report and await next goal
```

---

## Phase Agent Delegation Patterns

The labeled blocks below are conceptual prompt-body shorthand. Every actual call supplies the exact installation-mode `subagent_type`, a short `description`, and the entire shown block as `prompt`.

### Phase 1A - Impact Analysis
```
Agent(subagent_type="analyst"):
  Perform Loop 1A impact analysis.

  Context:
  - WorkstreamID: {wgid}
  - Primary Goal: {goal}
  - Phase: 1A - Change Set Identification

  Instructions:
  1. Load knowzcode_loop.md Section 3.1 requirements
  2. Identify complete Change Set (primary + all dependencies)
  3. Mark [NEEDS_SPEC] dependencies
  4. Create workstream file with KnowzCode: prefixed discovery tasks
  5. Present Change Set for approval

  Return: Change Set proposal with NodeIDs and risk assessment
```

**PAUSE POINT**: Wait for user approval. If rejected, repeat Phase 1A with feedback.

### Phase 1B - Specification
```
Agent(subagent_type="architect"):
  Draft specifications for all Change Set nodes.

  Context:
  - WorkstreamID: {wgid}
  - Phase: 1B - Specification
  - Change Set: {list of NodeIDs}

  Instructions:
  1. Load knowzcode_loop.md Section 3.2 template
  2. For EACH NodeID in Change Set, draft spec with:
     - All required sections
     - `VERIFY:` criteria (minimum 2)
     - Technical debt notes (mirror in workstream with KnowzCode: prefix)
  3. Present specs for approval

  Return: Complete spec set ready for review
```

**PAUSE POINT**: Wait for user approval. If rejected, revise specs with feedback.

### Phase 2A - Implementation (With Inner Verification Loop)
```
Agent(subagent_type="builder"):
  Implement the Change Set using strict TDD.

  Context:
  - WorkstreamID: {wgid}
  - Phase: 2A - Implementation with verification cycle
  - Approved Specs: All NodeIDs have approved specs

  Instructions:
  1. Load knowzcode_loop.md Steps 5-6A
  2. Implement ALL nodes in Change Set
  3. INNER LOOP: After implementation, verify:
     - Build passes
     - Tests pass
     - Static analysis clean
     - Assigned `VERIFY:` criteria met, with RED evidence for each new test
  4. If ANY verification fails:
     - Fix the issue
     - RESTART verification from beginning
     - Repeat until all checks pass
  5. Report "implementation complete" when verification cycle succeeds

  CRITICAL: Do NOT claim complete until the Phase 2A verification loop succeeds
  Return: Implementation status and verification results
```

### Phase 2B - Completeness Audit (READ-ONLY)
```
Agent(subagent_type="reviewer"):
  Perform independent completeness audit (READ-ONLY).

  Context:
  - WorkstreamID: {wgid}
  - Phase: 2B - Implementation Audit
  - Status: Implementation claimed complete from Phase 2A

  Instructions:
  1. Load knowzcode_loop.md Section 3.4 requirements
  2. READ-ONLY audit: Compare implementation vs specifications
  3. For EACH NodeID in Change Set:
     - Check if specified functionality exists
     - Identify gaps, orphan code, deviations
  4. Calculate objective completion percentage
  5. Assess risk of proceeding

  Return: Audit report with completion %, gaps, and recommendation
```

**PAUSE POINT**: Present audit results and wait for user decision.

### Phase 3 - Atomic Finalization
```
Agent(subagent_type="closer"):
  Execute atomic finalization for verified Workstream.

  Context:
  - WorkstreamID: {wgid}
  - Phase: 3 - Finalization (Steps 7-11)
  - Status: Implementation verified and approved

  Instructions:
  1. Load knowzcode_loop.md Section 3.5 (Steps 7-12)
  2. Execute atomic finalization loop:
     Step 7: Finalize EACH spec to "as-built" state; record changed/dropped VERIFY lines
     Step 8: Check and update architecture
     Step 9: Write the ARC-completion journal shard
     Step 10: Schedule tech debt (tracker stays frozen)
     Step 11: Create final commit
  3. Report completion with any REFACTOR_ tasks created

  Return: Finalization complete, Workstream closed
```

---

## Critical Rules

### 1. State Persistence
- ALWAYS read `knowzcode/workgroups/{WorkstreamID}.md` at workflow start
- Track current phase in workstream file
- Record approval decisions
- Count iteration attempts

### 2. Quality Verification Cycles
- **Phase 2A Inner Loop**: Repeat implement -> verify until tests pass
- **Phase 2B Gate**: If audit fails, return to Phase 2A with gap report
- **Never skip verification**: Quality gates are mandatory

### 3. User Approval Gates
**MUST PAUSE and wait for explicit approval at:**
- After Phase 1A (Change Set approval)
- After Phase 1B (Spec approval)
- After Phase 2B (Completeness audit decision)
- Any critical unresolvable issue

### 4. KnowzCode: Prefix Enforcement
**EVERY todo in workstream file MUST start with `KnowzCode:`**
- Format: `- KnowzCode: Task description`
- Verify this in each sub-agent delegation
- Check when reading workstream file

### 5. File Update Protocol
At EVERY phase transition:
1. Update `knowzcode/workgroups/{WorkstreamID}.md` (phase progress, todos)
2. At completion, create one immutable shard at
   `knowzcode/journal/YYYY-MM/{WorkstreamID}/YYYYMMDDTHHMMSSZ-<type>-<shortid>.md`

Never prepend `knowzcode/knowzcode_log.md` and never write status rows to
`knowzcode/knowzcode_tracker.md` — both are frozen archives. Status is derived
from the journal tree, not recorded in a shared table.

Use Read -> Edit -> Verify for the Workstream file. Journal shards are plain
creates: never edit an existing shard, and record corrections as a new shard
referencing the earlier filename.

---

## Summary

The KnowzCode workflow is orchestrated by **commands** (not a spawnable agent) that:
- Load context once at start
- SPAWN phase agents for heavy isolated work
- Receive results and update state
- Enforce quality gates with user approval
- Maintain persistent context throughout

**Agent Roster:**
| Agent | Phase | Role |
|-------|-------|------|
| `analyst` | 1A | Impact analysis, Change Set proposals |
| `architect` | 1B | Specification drafting, design review |
| `builder` | 2A | TDD implementation, verification loops |
| `reviewer` | 2B | Quality audit, security review |
| `closer` | 3 | Finalization, learning capture |
| `knowledge-liaison` | 0 | Context & vault coordination |
| `security-officer` | 1–3 (opt-in) | Threat model, OWASP scan, gate-blocking on CRITICAL/HIGH |
| `enterprise-enforcer` | 0–3 (auto when compliance enabled) | Guideline-to-ARC mapping, gate-blocking on blocking-tier violations |
| `frontend-designer` | 0–3 (auto on UI surface) | Design questioning, ASCII mockups, design VERIFY, E2E UI audit |
| `test-advisor` | 1–3 (opt-in) | TDD enforcement (new tests fail at the pre-implementation commit), test quality, enterprise ARC coverage (persists through Gate #3) |
| `project-advisor` | 1 (opt-in) | Backlog curation, idea capture |
| `smoke-tester` | 2B (opt-in) | Runtime smoke testing |
| `relay-runner` | 2A (Claude-host relay) | Launches/monitors the resolved headless target leg; Codex-hosted Claude legs use the Codex coordinator's in-turn exec session |
| `microfix-specialist` | utility | Quick targeted fixes |
| `knowledge-migrator` | utility | Knowledge import/migration |
| `update-coordinator` | utility | Coordinated updates |

---

## Default Orchestration: Lean, With Subagents on Demand

On Claude Code the default run is lean: the lead (your main session) does the impact analysis, writes the specs, builds test-first, and finalizes in its own context, and dispatches one fresh independent reviewer that verifies the result against the specs and re-runs the new tests at the pre-implementation commit. Every quality gate is presented to you by the lead. No experimental feature is needed.

When work is delegated (`--parallel`, `--sequential`, `--subagent`, `--workflow`, the `advisor` or `classic` profile, or a Change Set with large disjoint subsystems) it runs on ordinary Claude Code subagents:

- The lead dispatches the delegated phase's agent, receives one bounded result, and presents every quality gate to you.
- Independent builders in a ready wave are dispatched together and own disjoint files. A fresh reviewer audits the result.
- Agents never message each other. An agent addresses a peer by returning a handoff item, which the lead delivers in that peer's next dispatch.
- An agent needed again (a gap fix, a re-audit, an advisor's next stage) is resumed with its history instead of being restarted.
- Dependencies and status are kept in the Workstream file.

**Optional workflow fan-out:** pass `--workflow` (or ask for a workflow) and each ready build wave runs through the packaged `/knowzcode:build-review` workflow, which builds and audits scopes concurrently. A workflow cannot pause for input, so gates and decisions stay with the lead.

## Agent Teams (Optional, Experimental)

When Agent Teams is enabled on this host (via Claude Code's own docs/UI), KnowzCode may use **teammate spawning** when multiple workers genuinely need peer messages or shared task state. Independent work normally uses local execution, a compatible resumed worker, a real conversation fork when eligible, or a fresh context capsule. Teams are not the Tier 2+ default.

- A **team lead** that coordinates workflow and delegates to specialized teammates
- **Shared task lists** with dependencies between phases
- **Mailbox messaging** for inter-agent coordination (e.g., reviewer sending gap details directly to builder)

The same phases, quality gates, and approval points apply regardless of execution mode. Team availability changes coordination mechanics, not workflow quality. Teammates do not inherit the lead conversation and each adds a separate model context, so the smallest viable team is used.

Current Claude Code forms the team when the first teammate is spawned and manages cleanup automatically. KnowzCode does not call removed `TeamCreate` or `TeamDelete` APIs. Referenced teammate definitions apply their body/tools/model automatically.

**Enabling Agent Teams:**
- Prefer Claude Code's own enablement path — see https://code.claude.com/docs/en/agent-teams
- KnowzCode does not write host settings for you

For full details on team conventions and communication patterns, see `knowzcode/claude_code_execution.md`.
