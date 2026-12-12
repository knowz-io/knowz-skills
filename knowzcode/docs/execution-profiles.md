# Execution Profiles

KnowzCode on Claude Code supports four explicit model profiles. **`frontier` is the default**: Opus on a lean workflow, with Fable available on request. Context-affinity routing is configured separately under `context_efficiency`, so topology/cache experiments never silently change a user's model profile.

The choice is yours and asked exactly once: `/knowzcode:setup` asks during setup, and if no `profile:` is configured, the first `/knowzcode:work` asks and saves your answer to `knowzcode/knowzcode_orchestration.md` — no run ever re-asks.

| Profile | When to Use | Mode | Requires |
|---------|-------------|------|----------|
| `frontier` (default) | The lean workflow on Opus: your main session plans, builds test-first, and finalizes; one fresh independent reviewer verifies. Fable is opt-in per run or per project. | Lean; delegation on request | Any provider. Direct Anthropic API (or Claude Platform on AWS) only for the Fable opt-ins |
| `standard` | Same lean workflow with the Fable opt-ins ignored — every agent uses its frontmatter default (mostly Opus). | Lean; delegation on request | Any Claude Code version, any provider |
| `advisor` | Cost-sensitive work where Sonnet + advisor-tool is acceptable quality. ~12% cheaper on coding tasks (per Anthropic benchmarks). | Delegated (execution runs on Sonnet agents) | Claude Code v2.1.100+, direct Anthropic API |
| `classic` | You want deterministic execution without conversation inheritance or teammate coordination. | Delegated: local / resume / fresh named agents | — |

## How the `frontier` profile works

By default `frontier` routes nothing to Fable. Every agent runs on its own model assignment, and the default run uses only one agent besides your main session: the fresh independent reviewer at Phase 2B.

Why the default changed: a measured comparison across 18 live sessions found that routing review and critique agents to Fable, and dispatching an agent per phase, multiplied cost and wall time without improving hidden-test results. One context that has read the code plans and builds better than a chain of agents that each re-read it; the independent reviewer is the part of the old flow that caught real defects, and it stays.

Fable is opt-in where it pays:

| Opt-in | Flag | Config | Agents routed to Fable |
|--------|------|--------|------------------------|
| Fable planning | `--fable-plan` | `fable_plan: true` | analyst, architect, plan-validator, simplicity-critic |
| Fable execution | `--fable-execution` | `execute_on_fable: true` | builder, closer, smoke-tester, frontend-designer, microfix-specialist, knowledge-migrator, update-coordinator |

The reviewer and the `lens-*` review lenses are never routed to Fable by a profile. With `--fable-plan`, planning and specification are delegated to the analyst and architect on Fable, which write a deeper spec for the Opus build. Use it for an ambiguous or architecture-heavy change.

## Review depth is separate from the profile

| Setting | Default (`auto`) on Claude Code | Full set |
|---------|--------------------------------|----------|
| `review_lenses` | Risk-triggered: only `lens-migrations`, when the diff touches database schema, SQL, ORM models, migrations, or row-level security. The reviewer covers the rest. | `review_lenses: all`, `--thorough`, or `--lenses=<csv>` |
| `spec_critics` | Risk-triggered: plan-validator and simplicity-critic run when the Change Set has three or more NodeIDs, or under `advisor`. | `spec_critics: all`, `--thorough`, or `--spec-critics` |

Existing projects keep `review_lenses: auto` and `spec_critics: auto` in their copied config; the plugin now reads `auto` as risk-triggered, so no config edit is needed. Set `all` to get every diff-matched lens and the critics on every Tier 3 run.

## How the `advisor` profile works

Claude Code's advisor tool lets a Sonnet-based agent consult Opus mid-generation within a single API call. Under `advisor` profile, the agents listed below switch to Sonnet and get an advisor-guidance block in their spawn prompt:

| Agent | `advisor` | `standard` | `classic` |
|-------|-----------|---------|-----------|
| architect, analyst, plan-validator, simplicity-critic, security-officer, enterprise-enforcer | opus | opus | opus |
| builder, reviewer, closer, smoke-tester, microfix-specialist, frontend-designer, lens-loose-ends, lens-errors, lens-types, lens-migrations, lens-instructions, lens-comments, lens-simplify | **sonnet** | opus | opus |
| knowledge-liaison, code-explorer, spec-validator-fixer, handoff-builder, test-advisor, project-advisor | sonnet | sonnet | sonnet |
| knowledge-migrator, update-coordinator (utility) | opus | opus | opus |

Strategic agents (architect, analyst, security-officer, enterprise-enforcer) stay on Opus — the advisor tool adds no value where the whole task is reasoning.

## Configure

In `knowzcode/knowzcode_orchestration.md`:

```yaml
profile: frontier    # default; or: standard, advisor, classic
fable_plan: false    # true = plan and spec on Fable (frontier only)
```

The portable efficiency objective is independent:

```yaml
context_efficiency:
  rollout: observe       # off|observe|shadow|canary|on
  profile: balanced      # quality|balanced|economy|latency
```

`observe` records actual routing without claiming savings. Promotion to an
adaptive rollout requires paired cost, latency, quality, rework, and security
evidence; cached tokens may be billed less while still occupying context.

Or override per-invocation:

```bash
/knowzcode:work "build X" --profile=advisor
/knowzcode:work "redesign the auth flow" --fable-plan
/knowzcode:work "build critical auth flow" --thorough
/knowzcode:audit --profile=standard
```

## Graceful fallback

When `profile: advisor` is set but the advisor tool is unavailable on this host (for example experimental betas disabled, or the host is routed through Bedrock/Vertex/custom endpoints rather than the direct Anthropic API), `/work` and `/audit` automatically fall back to `standard` with a clear message. Your workflow proceeds — you just don't get the cost savings.

Similarly, the Fable opt-ins (`--fable-plan`, `--fable-execution`) need Fable, which runs on the direct Anthropic API (or Claude Platform on AWS) and needs 30-day data retention. If Fable is unavailable on this host (for example Bedrock/Vertex/Foundry routing), the agents that would have used it fall back to Opus with a clear message and the run proceeds as an all-Opus flow. Without an opt-in, `frontier` has no Fable dependency.

## Conflicts

Profiles select model/tool policy, not coordination topology. `--profile=advisor` is valid with `--sequential` and `--subagent`; it never enables or requires Agent Teams. `teams` is still accepted as a deprecated alias for `standard`; neither enables Agent Teams. Agent Teams requires separate explicit configuration and is selected at runtime only for genuine peer coordination.

## Roll back

Delete the `profile:` line from `knowzcode/knowzcode_orchestration.md` (or omit `--profile` on the CLI) to use the default (`frontier`). To get the earlier Fable-heavy behaviour for a run, combine `--fable-plan` with `--thorough`. No migration needed.
