# KnowzCode Developer Guide

## What This Is

This folder is the source of the KnowzCode plugin. Working here means changing the framework itself, not using it on a project. Users get their own project files from `/knowzcode:setup`.

For what the product does, see [README.md](README.md). For user documentation, see [docs/](docs/).

## Install Surfaces

There is no standalone installer. Each host installs from this repository with its own plugin system, and `/knowzcode:setup` scaffolds the project.

| Host | Reads | Install |
|------|-------|---------|
| Claude Code | `.claude-plugin/marketplace.json` → `knowzcode/` | `/plugin install knowzcode@knowz-skills` |
| Codex | `.agents/plugins/marketplace.json` → `plugins/knowzcode/` | `codex plugin add knowzcode@knowz-skills` |
| Copilot CLI | `.claude-plugin/marketplace.json` → `knowzcode/` (skills only; agents need `*.agent.md`) | `copilot plugin install knowzcode@knowz-skills` |
| Cursor | `.cursor-plugin/marketplace.json` → `knowzcode/.cursor-plugin/plugin.json` | Customize → From GitHub Repository |
| Gemini CLI | Latest GitHub Release asset `knowzcode.tar.gz`, built from `knowzcode/.gemini/` | `gemini extensions install https://github.com/knowz-io/knowz-skills` |
| Antigravity | `antigravity/knowzcode/`, generated from the Gemini skills | From a clone: `agy plugin install ./antigravity/knowzcode` |

Gemini requires `gemini-extension.json` at the root of what it installs, and its git-clone path (`--ref <branch>`) fails in Gemini CLI 0.70–0.71, so the extension ships as a release archive. `scripts/build-gemini-extension.mjs` assembles it and `.github/workflows/gemini-extension.yml` attaches it to the GitHub Release for every `knowzcode/v*` tag, marked Latest.

Gemini resolves an install without `--ref` to the repository's **Latest** release and uses its single asset. Keep exactly one asset on that release, and never mark a release without the KnowzCode archive (for example a Knowz-only release) as Latest.

Build locally with `node scripts/build-gemini-extension.mjs` (output in `dist/`, gitignored) and test with `gemini extensions install ./dist/gemini-knowzcode`.

Rebuild the Antigravity plugin with `node scripts/build-antigravity-knowzcode.mjs`. Do not edit `antigravity/knowzcode/` by hand.

The plugin tree has no bundled installers. The Claude plugin directory policy does not allow instructions that tell Claude to download and run an installer, or to forward credential environment variables.

## Build and Test

Run all of these from the repository root before you open a pull request:

```bash
(cd knowzcode && npm test)
node --test scripts/*.test.mjs
node scripts/sync-codex-relay-surfaces.mjs --check
```

If the last command reports drift, run it again without `--check` and commit the result.

`npm test` runs the contract tests, the mirror check, and the surface validator. `scripts/harness-polish-contract.test.mjs` pins run budgets, packet limits, `--refresh`, the harness audit, and cross-host lens defaults; add a failing assertion there before you change that instruction text.

Skills that change files in a project have a live check as well. It runs the real skill in a headless Claude Code session against a throwaway project and inspects the result on disk. It calls the model (about $1.50 for all four scenarios on Sonnet at low effort), so it is not part of CI. Run it before a release that touches setup, status, audit, or the run budget in work:

```bash
node scripts/live-acceptance.mjs                  # refresh, status, harness, budget
node scripts/live-acceptance.mjs refresh --model opus --effort high
node scripts/live-acceptance.mjs budget --model haiku   # a declared dollar ceiling must not buy a run without the workflow
```

## Repository Structure

```
├── .claude-plugin/
│   └── plugin.json              # Plugin manifest
├── .cursor-plugin/plugin.json   # Cursor manifest
├── .gemini/                     # Gemini commands, skills, and agents
├── skills/                      # 14 skills: 11 commands + 3 that respond to plain words
│   ├── work/SKILL.md
│   ├── explore/SKILL.md
│   ├── fix/SKILL.md
│   ├── audit/SKILL.md
│   ├── relay/SKILL.md
│   ├── setup/SKILL.md
│   ├── status/SKILL.md
│   ├── telemetry/SKILL.md
│   ├── telemetry-setup/SKILL.md
│   ├── finish/SKILL.md          # Command: autonomous completion from a handoff
│   ├── regroup/SKILL.md         # Command: local context handoff
│   ├── regroup-trigger/SKILL.md # Plain words: offers regroup before clearing context
│   ├── continue/SKILL.md        # Plain words: resumes work
│   └── start-work/SKILL.md      # Plain words: builds an approved plan
├── agents/                      # 28 agent definitions
│   ├── analyst.md               # Phase 1A — impact analysis
│   ├── code-explorer.md         # Stage 0 / Explore — budgeted skeleton-first tracer
│   ├── architect.md             # Phase 1B — specification drafting
│   ├── plan-validator.md        # Pre-Gate #2 / Explore — 6-check codebase feasibility critic
│   ├── simplicity-critic.md     # Pre-Gate #2 / Explore — adversarial over-engineering critic
│   ├── spec-validator-fixer.md  # Step 6 / Spec hygiene — safe descriptive fact repair
│   ├── builder.md               # Phase 2A — TDD implementation
│   ├── reviewer.md              # Phase 2B — ARC/VERIFY compliance & integration audit
│   ├── lens-loose-ends.md       # Phase 2B / Audit lens — repo-wide mirrors, companions, reuse
│   ├── lens-errors.md           # Phase 2B / Audit lens — silent failures & designed degradation
│   ├── lens-types.md            # Phase 2B / Audit lens — type invariants & boundary parsing
│   ├── lens-migrations.md       # Phase 2B / Audit lens — SQL/ORM bindings, migrations, RLS
│   ├── lens-instructions.md     # Phase 2B / Audit lens — .md instruction consistency & conflicts
│   ├── lens-comments.md         # Phase 2B / Audit lens — comment rot, surplus, TODO forensics
│   ├── lens-simplify.md         # Phase 2B / Audit lens (opt-in) — behavior-preserving clarity
│   ├── smoke-tester.md          # Phase 2B — runtime smoke testing
│   ├── closer.md                # Phase 3 — finalization
│   ├── handoff-builder.md       # /knowzcode:regroup — disk-verified session handoff builder
│   ├── knowledge-liaison.md     # On demand — context & vault coordinator via knowz:reader/writer
│   ├── microfix-specialist.md   # Utility — single-file fixes
│   ├── relay-runner.md          # Phase 2A — external-agent relay leg monitor (Claude Team relay)
│   ├── knowledge-migrator.md    # Utility — vault migration
│   ├── update-coordinator.md    # Utility — plugin update coordination
│   ├── project-advisor.md       # Specialist (opt-in) — backlog curation
│   ├── security-officer.md      # Specialist (opt-in) — threat modeling
│   ├── test-advisor.md          # Specialist / diff lens — TDD probe, mutation probing, excess tests
│   ├── frontend-designer.md     # Officer (Full tier, when the approved change alters visible UI)
│   └── enterprise-enforcer.md   # Officer (auto when compliance_enabled) — guideline mapping, gate-blocking compliance
├── knowzcode/                   # Template files (copied into user projects on /knowzcode:setup)
│   ├── knowzcode_loop.md        # Core methodology (platform-neutral)
│   ├── platform_adapters.md     # Instruction file templates for other platforms
│   ├── prompts/                 # Phase prompt templates
│   ├── specs/                   # Component specification templates
│   └── ...                      # Vault routing is in knowz-vaults.md at the project root, not here
├── workflows/build-review.js    # Optional /knowzcode:build-review workflow
├── docs/                        # User documentation
├── GEMINI.md                    # Context file for the Gemini extension
├── DEV_GUIDE.md                 # This file
└── README.md                    # Product overview
```

## Key Development Conventions

- **`knowzcode/`** contains template files copied into user projects by `/knowzcode:setup`. A change here reaches new projects only. Existing projects keep their copies, so put behavior changes in `skills/` or `agents/`
- **`skills/`** has one folder for each skill, with a `SKILL.md`. The vault commands (`/knowz ...`) are in the separate knowz plugin: `/plugin install knowz@knowz-skills`
- **`skills/regroup/SKILL.md`** owns local context-clearing handoffs. It writes workflow state to `knowzcode/handoffs/`; Knowz only receives durable learnings extracted from that work.
- **`skills/regroup-trigger/SKILL.md`** is the non-writing pause/handoff detector. It only offers `/knowzcode:regroup`; it never writes directly.
- **Gemini regroup trigger decision:** Gemini has no passive trigger-skill surface here, so Gemini gets explicit `/knowzcode:regroup`, `/knowzcode:continue` and `/knowzcode:finish`.
- **Source-of-truth rule:** source skills under `knowzcode/skills/` are canonical. Packaged Codex skills under `plugins/knowzcode/skills/` and templates in both `platform_adapters.md` files must stay behaviorally aligned; platform-specific frontmatter may differ.
- Run `node scripts/sync-codex-relay-surfaces.mjs` from the repository root after changing packaged Codex skill surfaces or canonical framework/contracts; it refreshes generated-adapter blocks and byte-coupled plugin mirrors. CI/read-only checks use `--check`.
- **`agents/`** has one `.md` file for each agent
- **Terminology:** write "Workstream" in prose. Storage paths, shard types, and machine-readable fields keep the earlier spelling; see "Stable names" in `knowzcode/knowzcode_loop.md` section 2.1 and `scripts/workstream-naming-contract.test.mjs`
- **`workflows/`** contains optional workflow scripts (`build-review.js` → `/knowzcode:build-review`). They only run work in parallel. Quality gates stay with the lead, because a workflow cannot ask the user
- **Orchestration default:** lean. The lead does the work and starts one fresh reviewer. Subagents with lead-routed handoffs run when a flag, profile, or risk calls for them. Agent Teams is experimental and opt-in. Never make a default path depend on it
- **`knowzcode/platform_adapters.md`** holds the adapter templates for Claude Code, Gemini, Codex, Cursor, Copilot, and Windsurf
- **`knowzcode/prompts/`** holds phase prompt templates used by commands and agents
- **`knowzcode/knowzcode_loop.md`** is the core methodology. It must stay platform-neutral: no Task tool, no subagent references, and no Claude Code-specific syntax
- **Enterprise compliance** is enforced by the `enterprise-enforcer` agent in Full runs, and checked by `/knowzcode:audit compliance`. See [docs/enterprise-compliance.md](docs/enterprise-compliance.md)
- **User documentation:** state each fact in one place and link to it. The command table lives in `README.md`, and the flag table lives in `docs/workflow-reference.md`

## Claude Workers

**If you were spawned as a subagent or teammate:**
1. Your referenced agent definition body, tools, and model are already applied; do not reread that definition unless the prompt identifies a version mismatch.
2. Read only the assigned capsule/spec criteria, owned files, and conditional references.
3. Follow the output policy: bounded result for a tiny read-only check; durable handoff for material/resumable work; artifact path for raw logs.
4. Teams are optional and only for real peer coordination. The first teammate spawn forms the runtime-managed team; there is no `TeamCreate`/`TeamDelete` lifecycle.
5. For current fork, resume, team, cache, and permission semantics, see `knowzcode/claude_code_execution.md`.

## Documentation References

- [docs/subagent-architecture.md](docs/subagent-architecture.md): Subagent roster, diff-triggered review lenses, pre-Gate #2 critics, and Claude/Codex/Gemini parity
- [knowzcode/agent_roles.md](knowzcode/agent_roles.md): Portable role contracts loaded by Codex and non-Claude hosts
- [knowzcode/claude_code_execution.md](knowzcode/claude_code_execution.md): Claude resume/fork/subagent/team conventions
- [knowzcode/context_efficiency.md](knowzcode/context_efficiency.md): portable context routing, lineage, and measurement
- [knowzcode/platform_adapters.md](knowzcode/platform_adapters.md): Platform adapter templates
- [knowzcode/knowzcode_loop.md](knowzcode/knowzcode_loop.md): Core methodology
