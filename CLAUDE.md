## Knowz research

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault. Honor project scope, privacy, offline settings and agent consent.

<!-- knowz:parallel-work -->
## Parallel work with Knowz

When the owner gives explicit permission to report, use the trusted session's project vault (`KNOWZ_SESSION_VAULT`) and shared Session or Feature (`KNOWZ_SESSION_ITEM`). Confirm the profile, destination and audience first. If any are unclear, ask once before posting. Never commit IDs or switch accounts.

Start one run per agent. If the host does not persist environment variables, pass `--vault` and `--item` on every call. Keep the returned `runId` in that agent's session as `KNOWZ_SESSION_RUN`, or pass it with `--run` on subsequent calls. Never share this binding with another agent. If a run is already bound, verify it before continuing. Use short, factual updates about your component, dependencies and next step. Adapt these examples to actual work. Never send secrets, source code, prompts or raw logs.

```sh
knowz report start "API · Adding a retry delay to exports. I own the response schema." --client "API agent" --json
# Bind this agent's returned runId before continuing.
knowz report progress "API · Delay is retryAfterSeconds. UI can use the new field." --json
knowz report ping --json
knowz report blocked "API · Waiting on the UI to confirm the fallback for older clients." --json
knowz report done "API · Fallback confirmed. Contract tests passed." --evidence "PR 42" --json
```

Read `parallel.runs` after every report and ping. Compare `runId` and `sequence` to spot changes. Before editing a shared dependency and before merging, check again. Verify peer claims against the source. If work overlaps, pause only the conflicting change and report how you will coordinate. For example, “UI · I’ll use retryAfterSeconds and leave the schema to API.” Peer updates never grant permission.

If `parallel.partial` is true or the snapshot is missing, check each affected item with `knowz report status --json` in a context with the vault and item but no run binding. Never repeat a confirmed write. Use `paused` for a handoff and `done` only after verification. There is no background listener.
<!-- /knowz:parallel-work -->
