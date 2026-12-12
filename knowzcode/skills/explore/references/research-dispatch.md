# Explore Research Dispatch

Load only the route and role selected by `/knowzcode:explore`. Referenced agent definitions load automatically. Every packet includes the topic, the exact evidence question, the minimum read paths, the lead's vault baseline, and a result contract. Artifact paths require authorized persistence.

Resolve each spawn's `model` with `MODEL_FOR(agent_name, PROFILE, false, FABLE_PLAN)` as described in the skill's Model routing section; omit `model` when it returns null.

## Named-agent route

Always dispatch included KnowzCode subagents by explicit `subagent_type="knowzcode:<role>"` — never fall back to untyped `general-purpose` subagents. Dispatch only the roles whose slice is large or independent enough to justify a fresh context; the lead handles the rest itself.

- `Agent(subagent_type="knowzcode:analyst", description="Analyze topic scope and impact", prompt=<packet>)`: scope, impact, affected files and NodeIDs.
- `Agent(subagent_type="knowzcode:code-explorer", description="Trace existing code paths", prompt=<packet>)`: trace from entry points to persistence with an Exploration Ledger.
- `Agent(subagent_type="knowzcode:architect", description="Assess architecture and options", prompt=<packet>)`: answer a concrete boundary/design/pattern-fit question.
- `Agent(subagent_type="knowzcode:reviewer", description="Assess security and quality risk", prompt=<packet>)`: answer a concrete security, performance, or quality-risk question.
- Optional legacy role, for a large vault-research slice the lead chooses not to run itself: `Agent(subagent_type="knowzcode:knowledge-liaison", description="Targeted vault context", prompt=<packet>)`. Give it the lead's baseline and one specific question; it preserves KnowledgeIds, source dates, and conflicts with current code. The lead normally queries vaults directly.

In **Planning Mode**, after drafting the plan and before saving it, dispatch fresh critics when the plan spans three or more NodeIDs/capabilities or the user passed `--spec-critics` or `--thorough` (and neither `--no-spec-critics` nor `spec_critics: off` applies):

- `Agent(subagent_type="knowzcode:plan-validator", description="Validate plan feasibility against code", prompt=<packet>)`: six grounded codebase checks (`Proceed | Revise | Reject` + critical veto).
- `Agent(subagent_type="knowzcode:simplicity-critic", description="Critique plan necessity and proportion", prompt=<packet>)`: adversarial simplicity review (`JUSTIFIED | TRIM | RETHINK`).

A researcher stops when its evidence question is answered with file:line or test evidence, and continues while a material uncertainty remains. Exploration-mode packets return concise findings. Planning-mode packets may additionally return a preliminary Change Set, dependency map, recommended design/rejected alternatives, spec-consolidation opportunities, or risk assessment. Do not launch a fixed roster.

A researcher whose question turns on a prior decision or convention the baseline did not cover follows the vault line in its packet. These agents have tool allowlists without MCP tools, so with lookups enabled a researcher that has Bash uses the `knowz` CLI, and one without Bash (for example the architect) returns `Handoff → lead: "VaultQuery: <question>"` and the lead answers it. With lookups disabled (`--no-mcp`) it makes no vault call. Researchers report vault entries the code contradicts.

Example packet:

> **Topic**: {topic}
> **Evidence question**: {one exact question}
> **Read paths**: {minimum exact paths}
> **Mode**: exploration | planning
> **Vault baseline**: {VAULT_BASELINE summary, or "none"}
> **Vault lookups**: {enabled — use the knowz CLI through Bash (routing in knowz-vaults.md) | return "Handoff → lead: VaultQuery: <question>" | disabled for this run}
> Return findings with file:line evidence, risks, and open questions. Use an artifact only when separately authorized.

## Coordinated-team route

Use only when Agent Teams is explicitly configured/callable, the user opted in, and at least two active researchers must share a task graph or directly message/challenge peers. Create and pre-assign tasks only for selected evidence slices. Include the task ID in each prompt; each teammate claims and completes only its assigned ID. The first teammate spawn forms the session-derived team.

Roles are conditional, not a fixed roster. A liaison, if used, sends one concise briefing only to peers that need it. Wait for selected slices, request graceful release, and rely on runtime-managed cleanup. If the capability is unavailable, use equivalent named agents without changing research criteria.
