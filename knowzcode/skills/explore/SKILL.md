---
name: explore
description: "Explore a topic, investigate the codebase, or produce a structured implementation plan using vault knowledge, impact analysis, architecture assessment, and project context. Use when the user wants to EXPLORE, RESEARCH, or PLAN before deciding whether to build."
user-invocable: true
# Note: Also queries Knowz vaults (knowz CLI, or MCP search_knowledge/ask_question) when available
argument-hint: "[topic, question, or feature to plan]"
---

# KnowzCode Explore

Explore a topic, investigate the codebase, or produce a structured implementation plan before committing to implementation.

**Usage**: `/knowzcode:explore <topic, question, or feature to plan>`

**Examples**:
```
/knowzcode:explore "is the API using proper error handling?"
/knowzcode:explore "add user authentication with JWT"
/knowzcode:explore "how does caching work in this codebase?"
/knowzcode:explore "plan the migration to PostgreSQL"
/knowzcode:explore "design a notification system"
```

**Goal**: answer the user's question, or produce a plan someone can implement, with every claim backed by something read or run (file:line, test output, or a cited vault item). Research is complete when each evidence question has such an answer; keep going while a material uncertainty remains that would change the recommendation.

## When NOT to Trigger

- User wants to **implement or build** -> use `/knowzcode:work`
- User wants a **single-file fix** -> use `/knowzcode:fix`
- User wants to **audit or scan** existing code -> use `/knowzcode:audit`
- User wants to **save a learning** -> use `/knowz save`
- User says "implement the plan" or "go ahead" after research -> use `/knowzcode:start-work` (trigger skill)

## Common Invocation Patterns

These phrases indicate `/knowzcode:explore` intent:
- "explore how X works", "investigate X", "research X"
- "what's the architecture of X", "how does X work"
- "is X using proper Y?", "analyze X"
- "plan for X", "plan adding X", "evaluate options for X"
- "design X", "prepare for X", "explore adding X"

---

## Step 1: Validate Input

If no argument provided, ask: "What would you like me to explore?"

## Step 1.5: Auto-Detect Depth

Classify the query into one of two modes:

### Exploration Mode (lightweight)
Triggers on: questions ("how does X work?", "is X correct?", "analyze X"), "what's the architecture of X", investigative phrasing without action verbs.

- Write down the evidence questions the answer depends on. Stop when each is answered with something read or run; continue while a material uncertainty remains.
- Output: inline findings report (no file saved)
- The lead usually does this research itself. Dispatch a named agent only for a slice that is independently large or benefits from a fresh context.

### Planning Mode (deep)
Triggers on: "plan X", "explore adding X", "design X", "prepare for X", action verbs + feature nouns, "evaluate options for X", any phrasing that implies building or changing something.

- Same stop criteria as Exploration, applied to each evidence slice of the plan.
- Add the project management research angle (in-flight conflicts, related refactors, similar past work).
- Query vaults for prior decisions, conventions, and policies the plan must respect (see Step 4).
- Output: plan document saved to `knowzcode/planning/{slug}.md`
- The lead may research and draft the plan itself, or dispatch `knowzcode:analyst`, `knowzcode:architect`, `knowzcode:code-explorer`, or `knowzcode:reviewer` for slices that are large or independent. Plan critics run under the conditions in Step 4.

Announce the detected mode: `**Mode: Exploration** (lightweight research)` or `**Mode: Planning** (deep research with plan output)`

## Step 2: Check Initialization

If `knowzcode/` doesn't exist, inform user to run `/knowzcode:setup` first. STOP.

## Step 3: Set Up Execution Mode

Before any vault query or spawn, derive the evidence questions from the topic and detected depth. Delegation is available, not required:

- **Lead-direct** (default for a narrow question): the lead greps, reads, and runs what it needs in the current session.
- **Named agents**: dispatch `knowzcode:analyst`, `knowzcode:code-explorer`, `knowzcode:architect`, or `knowzcode:reviewer` when a slice is independently large (many files or a long trace), benefits from a fresh context, or can run in parallel with other slices. Prefer resuming a compatible named agent from earlier in this session over starting a new one. A skill declared with `context: fork` is isolated and does not inherit this conversation.

Select `coordinated-team` only when at least two active researchers must share a task graph or directly message/challenge peers and Agent Teams is configured/callable. Before the first teammate spawn, require that the user requested teammates/Team mode for this task or obtain current-run confirmation; environment configuration alone is not approval. The first teammate spawn forms the session-derived team. If unavailable, record `CAPABILITY_FALLBACK` and use named agents with the same research criteria.

Announce `**Execution Mode: Adaptive Research**`, or `**Execution Mode: Coordinated Research Team** — peer coordination required`. Runtime Team cleanup is automatic after graceful release.

The user MUST see the execution mode announcement before investigation begins.

## Step 3.5: Load Orchestration Config (Optional)

If `knowzcode/knowzcode_orchestration.md` exists, parse:
1. `MCP_AGENTS_ENABLED` = `mcp_agents_enabled` value (default: true). When false, explore makes no vault calls at all.
2. `PROFILE` = `--profile=<value>` flag if present (valid: `advisor`, `standard`, `classic`, `frontier`), else the `^profile:\s*(\S+)` line in config, else `frontier` (the default profile). Invalid value → warn + `frontier`.
3. `FABLE_PLAN` = true if `$ARGUMENTS` contains `--fable-plan`, else the `fable_plan:` value in config (default: false).
4. `SPEC_CRITICS_MODE` = `spec_critics` value (default: `auto`; `all`, `off`, or an explicit list are also valid).

Flag overrides: `--no-mcp` -> `MCP_AGENTS_ENABLED = false`; `--no-spec-critics` -> `SPEC_CRITICS_MODE = off`; `--spec-critics[=csv]` or `--thorough` -> force the plan critics on (the csv selects a subset).

If file doesn't exist, use defaults. Other config settings (`max_builders`, `default_specialists`) are not applicable to `/knowzcode:explore`.

### Model routing

`/knowzcode:explore` is planning and analysis. It honors the profile's model routing but never sets execution-on-Fable and never injects advisor guidance.

- Resolve each spawn's model with `MODEL_FOR(agent_name, PROFILE, false, FABLE_PLAN)` from `${CLAUDE_PLUGIN_ROOT}/skills/work/references/profile-models.md` (`../work/references/profile-models.md` from this skill's directory). Include `model: <value>` when it returns a value; omit `model` when it returns null. Do not hardcode a model at the spawn site.
- Under `PROFILE == "advisor"`, omit `model` when `MODEL_FOR` returns `"sonnet"`: the advisor tool is not wired into explore, so research stays on frontmatter defaults.
- Under the default `frontier` profile without `--fable-plan`, agents run on their frontmatter models (Opus for analyst, architect, reviewer, and the plan critics; Sonnet for code-explorer and knowledge-liaison). No agent is routed to Fable by default.
- With `FABLE_PLAN = true`, the planning roles (`knowzcode:analyst`, `knowzcode:architect`, `knowzcode:plan-validator`, `knowzcode:simplicity-critic`) resolve to Fable. Reviewers are never routed to Fable by a profile. Apply the Fable detection from `/knowzcode:work` Step 2.3: if Fable is unavailable on this host (for example Bedrock/Vertex/Foundry/custom routing), set `FABLE_DOWNGRADE = true`, use `model: "opus"` instead of `"fable"`, and announce the downgrade. If a `fable` spawn is instead rejected at runtime for any reason (no Fable entitlement, a zero-data-retention org, or an older Claude Code that doesn't recognize the alias), re-spawn that agent with `model: "opus"` and continue — the research never fails because Fable is unavailable.

Announce the profile once: `**Execution Profile: {PROFILE}** — agents on frontmatter models`, or, when `FABLE_PLAN` is active and not downgraded, `**Execution Profile: {PROFILE} + Fable planning** — analyst, architect, and plan critics on Fable.`

## Step 4: Investigate

Track slices locally by default. Use runtime task state only after coordinated-team mode is selected.

### Vault Access

If `MCP_AGENTS_ENABLED = false` (from Step 3.5, e.g. `--no-mcp`), make no vault calls at all: skip this section and Step 4.1, and set `MCP_ACTIVE = false`, `VAULTS_CONFIGURED = false`, `VAULT_BASELINE = null`.

The lead queries Knowz directly; no intermediary agent is required.

- **Recorded connection**: when `knowz-vaults.md` has a **Connection** line for the vault, use that one. If the recorded connection does not work on this machine (a missing profile exits `3`), use another one whose vault list contains the recorded ID. `cli:<profile>` means adding `--profile <profile>` to every `knowz` command.
- **CLI first otherwise**: if the `knowz` CLI is installed (`command -v knowz`), use it through Bash. Exit code `3` means it is signed out and `4` that it cannot reach the server; try MCP then: `knowz vault list --json`, `knowz search "<query>" --vault <id> --json`, `knowz ask "<question>" --vault <id> --json`.
- **MCP otherwise**: use the Knowz MCP tools under whatever server prefix is active (`mcp__knowz__*`, a claude.ai connector such as `mcp__claude_ai_<connector name>__*`, or a custom alias): `list_vaults`, `search_knowledge`, `ask_question`, `get_knowledge_item`. Load deferred tool schemas with `ToolSearch` before the first call.

**When to query**: at the start, whenever the topic touches an unfamiliar area, prior decisions, conventions, security or compliance policy, or a past incident. The vault holds the team's decisions and gotchas that the code alone does not show, so a plan or answer that ignores it can contradict an agreed direction. Make targeted follow-ups when a specific boundary or convention is still unclear. Treat results as prior knowledge to verify against live code, and flag any vault entry that the current code contradicts. Local code and current project files are authoritative for what the system does now.

Determine vault availability:
0. Reuse a timestamped availability result/baseline inside `mcp_health_ttl_minutes` (default 15) unless vault/connectivity configuration changed.
1. Otherwise read `knowz-vaults.md` from project root — parse vault IDs and routing descriptions. If the file is not found, list vaults (`knowz vault list --json` or `list_vaults(includeStats=true)`).
2. If listing fails AND no `knowz-vaults.md` exists -> `MCP_ACTIVE = false`, `VAULTS_CONFIGURED = false`. Announce: `**Knowz: not connected** — run /knowz setup to use team knowledge`
3. If listing fails BUT `knowz-vaults.md` has vault IDs -> `MCP_ACTIVE = false`, `VAULTS_CONFIGURED = true`. Announce: `**Knowz: could not reach the configured vaults** — anything you save from this run will be queued`.
4. If vaults are discovered but no `knowz-vaults.md` exists -> suggest `"Run /knowz setup to configure vault routing."` Set `VAULTS_CONFIGURED = true` (use discovered IDs for the baseline).
5. Set `MCP_ACTIVE` and `VAULTS_CONFIGURED` based on results. Announce: `**Knowz: connected — N vault(s) available**`

If no vaults are configured, suggest `/knowz setup`.

### Step 4.1: Baseline Vault Query (Lead-Direct)

If `VAULTS_CONFIGURED = true` and `MCP_ACTIVE = true` and no fresh baseline for this topic was reused, the lead runs a baseline before any agent dispatch:

1. Use `knowz-vaults.md` routing to pick the vaults whose descriptions fit the topic (for example the code/architecture vault for a design question, the policy vault for a compliance question), rather than every configured vault.
2. Run one topic-specific search per selected vault; use `ask` when a synthesized answer to a specific question is more useful than a result list.
3. Store all results as `VAULT_BASELINE`:
   ```
   VAULT_BASELINE:
   - {vault_name} ({vault_type}): {summary of results with KnowledgeIds, or "No relevant results found"}
   ```
4. **Failure handling**: if a query fails for a vault, log it and continue with the remaining vaults. If all queries fail, set `VAULT_BASELINE = "Vault queries failed — Knowz may be degraded"` and continue.
5. Announce: `**Vault Baseline: {N} vault(s) queried — {M} results found**`

If `VAULTS_CONFIGURED = false` OR `MCP_ACTIVE = false`, set `VAULT_BASELINE = null` and skip this step. Pass the baseline to any dispatched agent so it does not repeat the same query.

### Lead-Direct Research

The default for a narrow question, and the fallback when named-agent dispatch is unavailable:

1. **Vault knowledge**: start from `VAULT_BASELINE`. For a specific unclear aspect, run a targeted follow-up (`knowz search "<specific aspect>" --vault <id> --json`, `knowz ask "<question>" --vault <id> --json`, or `search_knowledge` / `ask_question` over MCP).
2. **Local context**: start with a topic grep/file inventory. Read matching specs first; load architecture for a boundary/design question, project standards for a convention decision, in-flight journal folders for an active-scope conflict, and closed Workstream shards (or the frozen `knowzcode_log.md`/`knowzcode_tracker.md` archives for pre-journal history) when historical implementation evidence matters.
3. **Codebase exploration**:
   - Grep for topic-related keywords across source files
   - Read the affected files to understand patterns and dependencies
   - Check test coverage for the topic area; run tests when behavior is in question
4. Proceed to Step 5 (Synthesis) with `VAULT_BASELINE` + local findings + codebase findings.

### Named-Agent Dispatch

Dispatch `knowzcode:analyst`, `knowzcode:code-explorer`, `knowzcode:architect`, or `knowzcode:reviewer` for slices that are independently large or benefit from a fresh context. Each gets one evidence question, the minimum read paths, and the vault baseline. Up to three read-only researchers may run concurrently by default. `knowzcode:knowledge-liaison` is an optional legacy role for a large vault-research slice; the lead normally queries vaults itself.

**Plan critics (Planning mode)**: run `knowzcode:plan-validator` and `knowzcode:simplicity-critic` against the drafted plan before saving it when the plan spans three or more NodeIDs or capabilities, or when the user passed `--spec-critics` or `--thorough`, or config has `spec_critics: all`. `--no-spec-critics` or `spec_critics: off` disables them. An explicit list in `spec_critics` (or the `--spec-critics=csv` value) selects which critics run. Fold their findings into the plan, or record why a finding was not adopted.

Read [references/research-dispatch.md](references/research-dispatch.md) immediately before a named-agent or coordinated-team dispatch, and load only the selected route and role packet. The reference defines exploration/planning prompts, optional liaison behavior, task ownership in Team mode, and result contracts; it cannot broaden file-write, artifact, vault, or Team-eligibility rules in this skill.

### Project Management Analysis (Planning Mode Only)

**After** any agent dispatches (or lead-direct research) and **before** synthesizing findings, the lead performs project management research directly:

1. Derive in-flight scope conflicts from `knowzcode/journal/*/*/` (excluding the `ungrouped` folder, which holds standalone events) folders that have no `*-arc-completion-*.md` or `*-workgroup-abandoned-*.md` shard; pick up related refactors from spec `Debt & Gaps` sections.
2. Read recent journal shards (newest-first by filename) when the plan depends on prior similar completion evidence. Fall back to the frozen `knowzcode_log.md`/`knowzcode_tracker.md` archives only for pre-journal history.
3. Read relevant architecture sections when the proposed design crosses a documented boundary.

Store findings for inclusion in the plan output.

## Step 5: Synthesize Findings

### Exploration Mode Output

Present findings inline (no file saved):

```markdown
## Investigation: {topic}

### Code Analysis
{summarized code findings, from lead research or analyst}

### Architecture Assessment
{summarized architecture findings}

### Security & Quality
{summarized security/quality findings}

### Existing Knowledge
- **Relevant Specs**: {list or "None found"}
- **Prior Workstreams**: {list or "None found"}
- **Vault Knowledge (Baseline)**: {VAULT_BASELINE results or "N/A — Knowz not configured"}
- **Vault Knowledge (Follow-ups)**: {targeted follow-up findings beyond baseline, or "None needed", or "N/A — Knowz not configured"}
- **Vault vs code conflicts**: {vault entries the current code contradicts, or "None"}

### Recommended Approaches

**Option 1**: {approach}
- Pros: ...
- Cons: ...

**Option 2**: {approach}
- Pros: ...
- Cons: ...

### Risks & Considerations
{synthesized risks}

### Complexity Assessment
- **Files identified**: {count} — {file list}
- **Potential NodeIDs**: {count} — {brief descriptions}
- **Architectural impact**: Yes/No — {reason if yes}
- **Security-sensitive**: Yes/No — {reason if yes}
- **External integrations**: Yes/No — {list if yes}
- **Estimated scope**: ~{N} lines across {M} files
- **Recommended tier**: Tier 2 (Light) / Tier 3 (Full)

Tier recommendation follows `/knowzcode:work` Step 5.5 classification rules:
- **Tier 3** if ANY: >3 files, >1 NodeID, architectural impact, security-sensitive, external integrations
- **Tier 2** if ALL: <=3 files, single NodeID, no arch changes, no security, no external APIs

---

**Ready to implement?** Say "implement", "do option 1", or "go ahead" to start `/knowzcode:work` with this context.
```

### Planning Mode Output

Save to `knowzcode/planning/{slug}.md` where slug is derived from the topic (2-4 word kebab-case):

```markdown
# Implementation Plan: {topic}

## Goal
{clear statement of what will be built}

## Prior Knowledge (from vaults)
**Baseline** (lead-direct): {VAULT_BASELINE results or "N/A — Knowz not configured"}
**Follow-ups**: {targeted findings beyond baseline, or "None needed"}
**Conflicts with current code**: {vault entries the code contradicts, or "None"}

## Impact Analysis
- **Estimated NodeIDs**: {list with descriptions}
- **Affected files**: {file list with change types}
- **Dependency map**: {which NodeIDs can parallelize}

## Architecture Proposal
- **Recommended approach**: {design with rationale}
- **Alternatives considered**: {why rejected}
- **Constraints**: {from vault knowledge + architecture docs}
- **Spec consolidation**: {existing specs to update vs new specs}

## Project Context
- **In-flight conflicts**: {overlapping in-flight Workstreams, or "None"}
- **Related backlog**: {REFACTOR tasks to bundle, or "None"}
- **Recent similar work**: {relevant journal shards, or "None"}

## Plan Critique
{plan-validator / simplicity-critic verdicts and how they were addressed, or "Not run — {reason}"}

## Risk Assessment
{risk with mitigation, one per bullet}

## Complexity
- **Files**: {count} — {file list}
- **Potential NodeIDs**: {count}
- **Tier**: 2 (Light) / 3 (Full)
- **Security-sensitive**: Yes/No
- **External integrations**: Yes/No

---
Ready to implement? Say "implement" or "go ahead".
```

## Step 5.5: Vault Capture Prompt

If `VAULTS_CONFIGURED = true`, present after findings. When `MCP_ACTIVE = false`, add that the capture will be queued in `knowz-pending.md` until `/knowz flush`:

```markdown
**Save to vault?** These findings can be captured to Knowz for future reference.
  **A) Save all findings** (analysis + architecture + discoveries)
  **B) Select which to save**
  **C) Skip**
```

**Handling**:
- **A**: Build one self-contained entry summarizing all findings (context, insight, rationale, file paths) and save it as described below.
- **B**: Ask which sections to save, then save only the selected content the same way.
- **C**: Proceed to Step 6.

**How to save** (one direct write per capture, by the lead):
1. Pick the target vault from `knowz-vaults.md` routing.
2. Dedup first: search the target vault for the title and key terms (`knowz search "<title or key terms>" --vault <id> --json`, or `search_knowledge`).
3. If a substantially similar item exists, amend it with the new delta (`knowz knowledge amend <id> "<delta>" --wait --json`, which worked only when the JSON says `"status": "completed"`, or `amend_knowledge_async`). If the CLI reports "API route was not found", make the same edit with `knowz knowledge get <id> --content --json`, then `knowz knowledge update <id> --file <path>` with the full content and only the delta changed. Read the item again just before the update and start over if its content changed. Otherwise create one item (`knowz knowledge create "<Title>" --content "<text>" --vault <id> --tag <t>`, or `create_knowledge`).
4. Write only through a connection whose vault list contains the target vault's ID, with the ID taken from `knowz-vaults.md` or the user. When several connections work and none is recorded, ask which one to use. If the write fails, check whether it was applied anyway; if not, append the entry to project-root `knowz-pending.md` exactly once, with the target vault, intended operation (create or amend), and KnowledgeId for an amend, then tell the user it is queued.

For a large batch of separate entries, `knowz:writer` is an optional helper: `Agent(subagent_type="knowz:writer", description="Persist exploration findings", prompt=<entries + target vault + dedup instructions>)`.

If `VAULTS_CONFIGURED = false`, skip this step silently.

### Vault Write Continuation

After Step 5.5 resolves (including if the user chose C/Skip), remain responsive to vault-write intent in follow-up messages. If this run was started with `--no-mcp` or vault access is disabled in config, do not write: tell the user the run is vault-free and that `/knowz save` will capture it. Otherwise watch for:

- "save this to vault", "capture this", "document this in the vault"
- "save as {type}" (e.g., "save as Guidelines", "save as a Decision")
- "put this in knowz", "add this to the vault"
- Any follow-up referencing vault/knowz + save/capture/document intent

When detected:
1. Ask the user what content to save (or confirm if they specified)
2. Resolve the target vault from `knowz-vaults.md` (project root)
3. Derive a title and tags from the content, applying the category the user named (e.g., "Guidelines")
4. Save with the same dedup-then-create-or-amend steps above, queuing to `knowz-pending.md` once on failure
5. Report success/failure to the user, with the KnowledgeId when available

This ensures vault writes work even after the structured A/B/C window closes.

## Step 6: Listen for Implementation Intent

Watch for: "implement", "do it", "go ahead", "option N", "start work", "build this"

When triggered:

**Exploration mode**: Invoke `/knowzcode:work "{original_topic}" --tier {recommended_tier}` and include a summary of investigation findings:

> **Explore investigation context:**
> - Files: {file list from complexity assessment}
> - Potential NodeIDs: {list}
> - Key risks: {top risks}
> - Recommended approach: {selected option or top recommendation}

**Planning mode**: Invoke `/knowzcode:work "Implement the plan in knowzcode/planning/{slug}.md"` passing the full plan file path in the goal text. The plan document contains all the context work needs to proceed.

This context gives work's analyst a head start and ensures correct tier classification.

---

## Cleanup

After synthesis is complete (or if the user cancels):

**Coordinated Team Mode**: Request graceful shutdown from active teammates and wait for their results. Runtime cleanup occurs automatically; do not invoke a separate delete action.

**Named-agent mode**: Release completed agents. Keep a handle only when a follow-up question is likely; planning artifacts provide cold recovery.

---

## Related Skills

- `/knowzcode:work` — Execute implementation after research
- `/knowzcode:audit` — Read-only quality scan (not exploratory)
- `/knowzcode:fix` — Single-file micro-fix
- `/knowzcode:start-work` — Trigger: "implement the plan" after research

## Notes

- Research stops when each evidence question is answered with something read or run, not at a fixed tool-call count
- The lead researches directly by default; named agents are for large or independent slices
- Investigation context is preserved when transitioning to `/knowzcode:work`
- Planning mode saves structured plan documents to `knowzcode/planning/`
- This replaces the old planning types (strategy, ideas, pre-flight, etc.)
