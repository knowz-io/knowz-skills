# Execution Profiles

KnowzCode on Claude Code supports four explicit model profiles. **`frontier` is the existing default** (Fable plans/specs/reviews, Opus builds). Context-affinity routing is configured separately under `context_efficiency`, so topology/cache experiments never silently change a user's model profile.

The choice is yours and asked exactly once: `/knowzcode:setup` asks during setup, and if no `profile:` is configured, the first `/knowzcode:work` asks and saves your answer to `knowzcode/knowzcode_orchestration.md` — no run ever re-asks. Set `profile: standard` (or `--profile=teams`) any time to opt out of frontier's Fable cost.

| Profile | When to Use | Mode | Requires |
|---------|-------------|------|----------|
| `frontier` (default) | Fable plans/specs/reviews every change; Opus executes. The most capable planning, at higher cost; auto-falls back to Opus if Fable is unavailable. | Parallel / Sequential / Subagent (your choice) | Direct Anthropic API (or Claude Platform on AWS) for Fable |
| `standard` | Opt OUT of frontier's Fable cost — all agents use their frontmatter defaults (mostly Opus). No external dependencies. | Parallel / Sequential / Subagent (your choice) | Any Claude Code version, any provider |
| `advisor` | Cost-sensitive work where Sonnet + advisor-tool is acceptable quality. ~12% cheaper on coding tasks (per Anthropic benchmarks). | Adaptive / Sequential / Coordinated (your choice) | Claude Code v2.1.100+, direct Anthropic API |
| `classic` | You want deterministic execution without conversation inheritance or teammate coordination. | Local / Resume / Fresh named agents | — |

## How the `frontier` profile works

`frontier` routes the reasoning-heavy phases to Fable and the build to Opus:

| Agent | `frontier` |
|-------|-----------|
| analyst, architect, plan-validator, simplicity-critic, reviewer, security-officer, test-advisor, project-advisor, enterprise-enforcer, lens-loose-ends, lens-errors, lens-types, lens-migrations, lens-instructions, lens-comments, lens-simplify | **fable** |
| builder, closer, smoke-tester, frontend-designer, microfix-specialist, knowledge-migrator, update-coordinator | opus |
| knowledge-liaison, code-explorer, spec-validator-fixer, handoff-builder | sonnet |

The idea: Fable produces an *exhaustive, per-change specification* (every change enumerated, each with a dedicated VERIFY criterion), then Opus — itself state-of-the-art at agentic execution — implements against it. You get frontier judgment on both ends (Fable writes the spec at Gate #2 and audits the build as reviewer at Gate #3) without paying Fable's premium on the highest-token phase, building. `/knowzcode:explore` also runs its research agents on Fable under this profile.

For the rare job where the implementation itself needs frontier reasoning, add `--fable-execution` (or set `execute_on_fable: true`) to run the execution agents on Fable too.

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
/knowzcode:work "build critical auth flow" --profile=frontier
/knowzcode:audit --profile=standard
```

## Graceful fallback

When `profile: advisor` is set but the advisor tool is unavailable on this host (for example experimental betas disabled, or the host is routed through Bedrock/Vertex/custom endpoints rather than the direct Anthropic API), `/work` and `/audit` automatically fall back to `standard` with a clear message. Your workflow proceeds — you just don't get the cost savings.

Similarly, `profile: frontier` requires Fable, which runs on the direct Anthropic API (or Claude Platform on AWS) and needs 30-day data retention. If Fable is unavailable on this host (for example Bedrock/Vertex/Foundry routing), the planning/review agents fall back to Opus with a clear message and the run proceeds as an all-Opus flow.

## Conflicts

Profiles select model/tool policy, not coordination topology. `--profile=advisor` is valid with `--sequential` and `--subagent`; it never enables or requires Agent Teams. `teams` is still accepted as a deprecated alias for `standard`; neither enables Agent Teams. Agent Teams requires separate explicit configuration and is selected at runtime only for genuine peer coordination.

## Roll back

Delete the `profile:` line from `knowzcode/knowzcode_orchestration.md` (or omit `--profile` on the CLI) to use the default (`frontier`). To restore the pre-0.19 all-Opus behavior, set `profile: standard`. No migration needed.
