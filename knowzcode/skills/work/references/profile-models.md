# Execution Profiles — Model Mappings

> **Paths:** paths that start with `../` or name a sibling reference file (for example `profile-models.md`) are relative to this file's own directory. Paths that start with `knowzcode/`, and bare framework file names such as `knowzcode_loop.md` or `knowzcode_orchestration.md`, refer to the project's `knowzcode/` directory.

**Purpose:** Single source of truth for profile → agent-model mappings. Load it when a model must be resolved: the `advisor` or `classic` profile, a Fable opt-in, or a fallback. Under `frontier` or `standard` with no Fable opt-in every agent runs on its frontmatter model, so the lead dispatches without a `model` parameter and does not need this file.

Profile resolution order: CLI flag `--profile={advisor|standard|classic|frontier}` wins over `profile:` in `knowzcode/knowzcode_orchestration.md`. If neither is set, the default is `frontier`.

---

## Why the mapping looks like this

Cost is driven by how many agents run and which model each runs on, far more than by prompt length. A measured Full-tier run on a four-file repository spent more on Fable review and critique agents than on everything else combined, with no gain in defects found over one fresh Opus reviewer. So no profile sends reviewers, lenses, or critics to Fable, and Fable is something you ask for when the planning problem is hard, not something every run pays for.

Capability also runs opposite to scaffolding: the stronger the model, the less structure it needs around it. `frontier` and `standard` therefore run lean (the lead does cohesive work itself, one fresh reviewer verifies), while `advisor` keeps more scaffolding because its execution runs on Sonnet.

---

## Profile Definitions

| Profile | Purpose | Shape | Advisor Required |
|---------|---------|-------|------------------|
| `frontier` (default) | Opus at high effort on a lean workflow: the lead plans and builds cohesive work itself and one fresh independent reviewer verifies it. Fable is opt-in for hard planning (`--fable-plan`) or hard execution (`--fable-execution`). | Lean; delegation allowed, not required | No |
| `standard` | Same lean workflow on frontmatter models with no Fable options at all. `teams` is accepted as a deprecated alias for `standard`. | Lean; delegation allowed, not required | No |
| `advisor` | Cost-optimized: execution roles run on Sonnet with the advisor tool for Opus-level guidance at decision points. Keeps delegated builders, tighter scopes, and spec critics, because Sonnet benefits from the guardrails. | Delegated, scaffolded | Yes |
| `classic` | Plain named-agent delegation with no conversation inheritance and no Team mode. | Delegated | No |

---

## Profile → Agent-Model Mapping

| Agent | `advisor` | `standard` | `classic` | `frontier` | `frontier` + `--fable-plan` | Rationale |
|-------|-----------|------------|-----------|------------|------------------------------|-----------|
| analyst | opus | opus | opus | opus | **fable** | Impact analysis / Change Set |
| architect | opus | opus | opus | opus | **fable** | Specification drafting |
| plan-validator | opus | opus | opus | opus | **fable** | Pre-Gate #2 feasibility critique (runs only when spec critics are active) |
| simplicity-critic | opus | opus | opus | opus | **fable** | Pre-Gate #2 necessity/proportion critique (runs only when spec critics are active) |
| reviewer | **sonnet** | opus | opus | opus | opus | The fresh independent verifier. Never routed to Fable by a profile |
| security-officer | opus | opus | opus | opus | opus | Threat modelling, opt-in specialist |
| enterprise-enforcer | opus | opus | opus | opus | opus | Guideline interpretation, conditional officer |
| lens-loose-ends | **sonnet** | opus | opus | opus | opus | Opt-in review lens |
| lens-errors | **sonnet** | opus | opus | opus | opus | Opt-in review lens |
| lens-types | **sonnet** | opus | opus | opus | opus | Opt-in review lens |
| lens-migrations | **sonnet** | opus | opus | opus | opus | Risk-triggered on DB/SQL/RLS diffs |
| lens-instructions | **sonnet** | opus | opus | opus | opus | Opt-in review lens |
| lens-comments | **sonnet** | opus | opus | opus | opus | Opt-in review lens |
| lens-simplify | **sonnet** | opus | opus | opus | opus | Opt-in report-only lens |
| test-advisor | sonnet | sonnet | sonnet | sonnet | sonnet | Opt-in specialist |
| project-advisor | sonnet | sonnet | sonnet | sonnet | sonnet | Opt-in specialist |
| builder | **sonnet** | opus | opus | opus | opus | Execution, when delegated |
| closer | **sonnet** | opus | opus | opus | opus | Finalization, when delegated |
| smoke-tester | **sonnet** | opus | opus | opus | opus | Runtime verification |
| frontend-designer | **sonnet** | opus | opus | opus | opus | Browser-based E2E verification |
| microfix-specialist | **sonnet** | opus | opus | opus | opus | Isolated micro-fix (`/knowzcode:fix --isolate`) |
| knowledge-migrator | opus | opus | opus | opus | opus | Utility |
| update-coordinator | opus | opus | opus | opus | opus | Utility |
| code-explorer | sonnet | sonnet | sonnet | sonnet | sonnet | Budgeted-read tracing |
| spec-validator-fixer | sonnet | sonnet | sonnet | sonnet | sonnet | Mechanical spec repair |
| handoff-builder | sonnet | sonnet | sonnet | sonnet | sonnet | Handoff assembly for `/knowzcode:regroup` |
| knowledge-liaison | sonnet | sonnet | sonnet | sonnet | sonnet | Optional legacy vault relay |

**Bold cells** are spawn-time overrides away from the agent's frontmatter default (the `standard` column).

**`--fable-execution` (`frontier` only):** when `execute_on_fable` is set (flag, or `execute_on_fable: true` in `knowzcode_orchestration.md`), builder, closer, smoke-tester, frontend-designer, microfix-specialist, knowledge-migrator, and update-coordinator resolve to `fable`. It affects delegated execution only: work the lead does itself runs on the session model.

**`--fable-plan` (`frontier` only):** when `fable_plan` is set (flag, or `fable_plan: true` in `knowzcode_orchestration.md`), the lead delegates Phase 1A/1B to `knowzcode:analyst` and `knowzcode:architect` on Fable instead of planning inline, and any spec critics that run also use Fable. Use it when the architecture is ambiguous or the specification itself is the hard part.

---

## MODEL_FOR() Resolution

Apply at every agent spawn or resume decision:

```
MODEL_FOR(agent_name, profile, execute_on_fable=false, fable_plan=false):
  IF profile == "advisor" AND agent_name IN {
    builder, reviewer, closer, smoke-tester, microfix-specialist, frontend-designer,
    lens-loose-ends, lens-errors, lens-types, lens-migrations,
    lens-instructions, lens-comments, lens-simplify
  }:
    RETURN "sonnet"

  IF profile == "frontier":
    IF fable_plan AND agent_name IN {analyst, architect, plan-validator, simplicity-critic}:
      RETURN "fable"        # opt-in: planning and plan critique
    IF execute_on_fable AND agent_name IN {
      builder, closer, smoke-tester, frontend-designer,
      microfix-specialist, knowledge-migrator, update-coordinator
    }:
      RETURN "fable"        # opt-in: execution
    # reviewer, security-officer, enterprise-enforcer, test-advisor, project-advisor,
    # every lens-*, and the Sonnet utilities are never routed to Fable.

  RETURN null               # agent frontmatter default
```

Both flags default to `false`; callers that do not pass them (for example `/knowzcode:audit`) get the defaults, and they affect only the `frontier` profile.

When `MODEL_FOR` returns non-null, include `model: <value>` in the spawn call. When it returns `null`, omit the parameter so the agent's frontmatter value is used. Keep model and effort stable while resuming one lineage; a change invalidates warmth and requires an explicit fresh dispatch.

> Route every spawn through `MODEL_FOR(agent_name, profile, execute_on_fable, fable_plan)` rather than writing a model name at the spawn site, so a profile change reaches every spawn.

---

## Effort

Effort is a session setting in Claude Code and applies to the lead; a subagent inherits it unless its definition sets `effort`. Recommended levels:

| Work | Effort | Why |
|------|--------|-----|
| Planning, specification, and independent verification | `high` or `xhigh` | These decide what gets built and what gets caught |
| Implementation | `high` | The default for agentic coding |
| Mechanical finalization, micro-fixes, retrieval | `medium` | Little judgment involved |

`max` rarely pays for itself here: it lengthens every phase without a matching gain in defects found. Lowering the session effort lowers it for every agent regardless of profile.

---

## Spawn-Prompt Injection Placeholders

Two placeholder blocks are resolved at spawn time (see [spawn-prompts.md](spawn-prompts.md)):

- `{advisor_guidance}` — the Advisor Guidance block when `profile == "advisor"` AND `MODEL_FOR(agent, profile) == "sonnet"`; otherwise an empty string.
- `{spec_depth_guidance}` — the Spec-Depth Guidance block when `profile == "frontier"` AND `fable_plan` is set AND the agent is `analyst` or `architect`; otherwise an empty string. It exists for the case where one model specifies and a different one builds, so the spec has to carry everything. When the lead plans and builds in one context, a cohesive spec with sharp `VERIFY:` criteria is the better deliverable.

---

## Profile -> Execution Mode Constraints

- `frontier`, `standard` -> lean by default; any delegation mode is available when the work calls for it.
- `advisor` -> delegates Phase 2A to `knowzcode:builder` on Sonnet and runs spec critics, because the advisor tool is only available to delegated Sonnet agents.
- `classic` -> disables Team mode and conversation inheritance; local, compatible resume, and fresh named agents remain available.

Agent Teams is a separate explicit runtime opt-in. No profile enables, recommends, or requires it. Even when configured, select coordinated-team mode only when at least two active peers need shared tasks or direct messaging.

## Advisor Requirements & Graceful Fallback

For `advisor`, fall back to `standard` model policy when the advisor tool is unavailable on this host (for example experimental betas disabled, or the host is routed through Bedrock/Vertex/Foundry/custom endpoints rather than the direct Anthropic API). Announce the host-capability reason without probing by making a paid API call. This fallback changes model/tool policy only.

---

## Fable Requirements & Graceful Fallback

Applies only when `--fable-plan` or `--fable-execution` is in effect. Fable (the `fable` alias) requires the direct Anthropic API (or Claude Platform on AWS); it is not available on Amazon Bedrock, Google Vertex AI, or Microsoft Foundry, and it requires 30-day data retention (not available under zero-data-retention orgs).

When Fable was requested but cannot be used, `/knowzcode:work` (Step 2.3) resolves the would-be `fable` spawns to `opus` and announces the downgrade; the run proceeds rather than failing. If Fable routing is known to be unavailable on this host (for example Bedrock/Vertex/Foundry/custom endpoints), downgrade `fable → opus` up front. The other cases (a zero-data-retention org, no Fable entitlement, an older Claude Code that does not recognize the alias) cannot be probed in advance, so they are caught at spawn time: if a `fable` spawn is rejected for any reason, re-spawn that agent with `model: opus` and continue.

Model identifiers use the bare aliases `fable`, `opus`, and `sonnet`, never pinned versions, so routing follows the latest release of each. Pin a full model ID in the mapping above only if you deliberately want to freeze a version.

---

## Related

- `../SKILL.md` — Steps 1.5 / 2.3 / 2.4 (profile, `--fable-plan`, `--fable-execution` resolution, detection/fallback) and flag handling
- `spawn-prompts.md` — `{advisor_guidance}` and `{spec_depth_guidance}` placeholder rules
- `parallel-orchestration.md` — spawn-time model-override application when work is delegated
- `../../audit/SKILL.md` — audit-side profile handling
- `knowzcode/knowzcode_orchestration.md` in the project (not a path relative to this file) — `profile:`, `fable_plan:`, and `execute_on_fable:` config
