# explore — Claude Operational Rules

Research and planning workflow for codebase investigation, architecture options, and implementation preparation.

Classify Exploration versus Planning and write down the evidence questions before dispatching anything. Research is done when each question is answered with something read or run; keep going while a material uncertainty would change the recommendation. There is no fixed tool-call budget.

The lead researches directly by default for a narrow question. Dispatch `knowzcode:analyst`, `knowzcode:code-explorer`, `knowzcode:architect`, or `knowzcode:reviewer` when a slice is independently large or benefits from a fresh context — always with explicit `subagent_type="knowzcode:<role>"`. Delegation is allowed, not required. In Planning mode, run `knowzcode:plan-validator` and `knowzcode:simplicity-critic` on the drafted plan when it spans three or more NodeIDs/capabilities or the user passes `--spec-critics` or `--thorough`; `--no-spec-critics` disables them. Named agents automatically receive their definitions; prompts contain one evidence question, minimum read paths, the vault baseline, and a result contract.

Prefer lead-direct work, then a compatible resumed agent, then a fresh named agent. A skill with `context: fork` does not inherit the active chat. Use a coordinated team only when researchers must share tasks or message/challenge peers and the user opted in; otherwise named agents provide the same research quality.

Models resolve through `MODEL_FOR(agent_name, PROFILE, false, FABLE_PLAN)` in `../work/references/profile-models.md`. The default `frontier` profile keeps agents on their frontmatter models; `--fable-plan` (or `fable_plan: true`) puts analyst, architect, and the plan critics on Fable, falling back to Opus when Fable is unavailable or a spawn is rejected. Never hardcode `model: "fable"`.

The lead queries Knowz directly — the `knowz` CLI when installed, otherwise the Knowz MCP tools under the active server prefix. Query at the start when the topic touches an unfamiliar area, prior decisions, conventions, security/compliance policy, or a past incident; make targeted follow-ups when a boundary is unclear; verify results against live code and flag contradictions. Use `knowz-vaults.md` routing to pick relevant vaults. `--no-mcp` or `mcp_agents_enabled: false` means no vault calls. Saves are one direct write per capture after a dedup search, amending an existing item where one fits, and queuing once to `knowz-pending.md` on failure.

Exploration results are inline summaries; planning results go to `knowzcode/planning/{slug}.md`. Load `references/research-dispatch.md` only for a named-agent or team route. Release workers after synthesis; Team cleanup is runtime-managed.
