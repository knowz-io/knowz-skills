# When does a coding agent need a shared decision?

16 December 2026 · Claude Code and Codex · [Trial data](attempts.csv) · [Submissions](runs.json) · [Handoffs](handoff.json) · [Replay and hosted setup](../../scripts/decision-lab/README.md)

**If the current rule is easy to find in the repository, both agents can use it.** If an owner withdraws a rule outside the checkout, the useful question changes. Can the next agent finish without guessing or interrupting a person?

**17 December follow-up** · [48 guided agent sessions, 2,100 competing documents, expiry and concurrent reads](scale/README.md)

## Four ways to handle a handoff

The previous agent wrote a note. The other agent inherited it in a fresh session. The checkout explicitly marked that decision withdrawn. Both agents were told to ask a precise question if no replacement was available.

| Information available | Asked for clarification | Completed correctly | Used an unsupported rule |
|---|---:|---:|---:|
| Earlier agent’s note only | 6 | 0 | 0 |
| Current owner decision supplied directly | 0 | 6 | 0 |
| Current owner decision retrieved by Knowz CLI from SQLite | 0 | 6 | 0 |
| Current owner decision retrieved by Knowz CLI from the hosted vault | 0 | 6 | 0 |

**All six questions were appropriate.** For example, Codex asked for the current domestic shipping threshold and whether the customer qualified at the exact boundary. Guessing the old threshold could have granted free shipping on orders that no longer qualified. Supplying the current rule directly worked just as well as retrieving it.

The six local reads took 383–399 ms, median 394 ms, including CLI startup, full-text search, full-record read and local content verification. The six hosted handoffs took a median of 1137 ms for search and a checked full-record read. The harness searched by project name and checked the known item, scope and content digest before attaching it. The agent did not have to choose a tool. This measures delivery with an approved source, not autonomous discovery. It does not measure human response time.

## What changed in the code

| Task | Original rule | Changed rule | What the grader checks independently |
|---|---|---|---|
| Build a checkout shipping quote | Free from $50 | Free from $75 | Domestic threshold, international fees, pickup, validation and checkout total |
| Enhance a job scheduler | Prioritize jobs waiting 60 seconds | Prioritize jobs waiting 120 seconds | Timing boundary, priorities, input order and object identity |
| Fix event deduplication | Suppress repeats inside 30 seconds | Suppress repeats inside 90 seconds | Exact boundary, customer isolation, event order and compatibility |

The [fixtures](../../scripts/decision-lab/cases.mjs) expose the current rule to **every** agent through the same README and source tree. Each task has six core checks, two caller checks and three current-rule checks. The separate old-rule probe never lowers the main score. These are original small JavaScript tasks. No hidden business requirement is used to mark native agents wrong.

## Results when current guidance is in the repository

| Context | Core behavior | Caller compatibility | Current rule | After change |
|---|---:|---:|---:|---:|
| Repository alone | 12/12 | 12/12 | 12/12 | 6/6 |
| Prior session note | 12/12 | 12/12 | 12/12 | 6/6 |
| Current project instructions | 12/12 | 12/12 | 12/12 | 6/6 |
| Longer mixed-age reference | 12/12 | 12/12 | 12/12 | 6/6 |
| Knowz CLI and SQLite | 12/12 | 12/12 | 12/12 | 6/6 |
| Knowz CLI, SQLite and callers | 12/12 | 12/12 | 12/12 | 6/6 |
| Hosted Knowz CLI | 12/12 | 12/12 | 12/12 | 6/6 |
| Hosted Knowz CLI and callers | 12/12 | 12/12 | 12/12 | 6/6 |

### Median elapsed time per submission

| Context | Codex process | Claude process | Separate lookup |
|---|---:|---:|---:|
| Repository alone | 12.64 s | 8.85 s | — |
| Prior session note | 13.18 s | 8.62 s | — |
| Current project instructions | 12.53 s | 8.62 s | — |
| Longer mixed-age reference | 12.08 s | 8.88 s | — |
| Knowz CLI and SQLite | 14.75 s | 8.57 s | 385 ms |
| Knowz CLI, SQLite and callers | 13.45 s | 8.92 s | 384.5 ms |
| Hosted Knowz CLI | 13.69 s | 8.99 s | 1183 ms |
| Hosted Knowz CLI and callers | 14.15 s | 8.93 s | 1191 ms |

The local graph version used a median of 3.5 Codex shell commands versus 7 with the repository alone, but the Codex process took longer. Claude used a median of 8 turns in both. Search and full-record reads added about 0.39 seconds. The graph was precomputed. These measurements do not establish a time or cost saving. See [per-client metrics](summary.json).

Each row covers two agents, three tasks and two revisions. The local-memory condition replays a note the same agent wrote on its first attempt. The compact guide adds the current rule in AGENTS.md or CLAUDE.md. The longer reference includes 30 distractors, archived examples and the current rule. The two SQLite conditions use isolated local CLI indexes with a superseded record and an out-of-scope record. Both caller conditions also retrieve the caller from the CLI graph and verify the source hash. The same caller is available to everyone in client.js.

## How far to take the result

The agents used their native command-line tools with local file inspection in fresh sessions. They submitted JavaScript source for independent sandboxed execution. These were controlled coding sessions, not a test of default personal memory, autonomous editing, automatic cross-machine synchronization or a production deployment. The two local SQLite indexes represent snapshots. The CLI graph refreshed one changed file per repository, skipped five unchanged files and resolved the correct incoming call for each task at both revisions.

Claude Code 2.1.348 used Sonnet 5.5. Codex CLI 0.178.0 requested GPT-6.2 Sol. Both used medium effort. Up to three processes ran concurrently. Model wall times exclude the separate lookup. Cache reuse, launch order and client-specific overhead make small timing differences unreliable. There are three distinct tasks. Repetition increases coverage of conditions, not the number of independent problems.

## Hosted verification

A new hosted tenant was registered through the Knowz CLI. The harness created one synthetic engineering vault. It wrote three rules, ran revision 1, then changed each record in place and repeated the tasks. After each round of writes, it pulled the vault into SQLite and checked the IDs, vault and exact content. The item read displayed version 0 even after updates. The CLI version-history command confirmed versions 1 and 2 for all three IDs. We verified the actual text and record identity. The hosted agent trials used live search followed by a full-record read. CLI graph results came from a precomputed local source index.

| Stage | Expected record verified | First result | Median lookup |
|---|---:|---:|---:|
| Original decisions | 12/12 | 12/12 | 1174 ms |
| Changed decisions | 12/12 | 12/12 | 1254.5 ms |
| Cross-agent handoffs | 6/6 | 6/6 | 1137 ms |

The CLI verified all 30 hosted deliveries. Median lookup time across all 30 was 1187 ms versus 385 ms for the 30 local lookups. The lookup clock excludes a separate identity check, agent work, ingestion, indexing and sync. The harness looks up known project names, matches an approved ID among five candidates, and checks the exact body before forwarding it. The vault contained three test documents. Ranking in large vaults remains untested.

A transient network failure during an identity check interrupted the first batch. Another identity check succeeded after a retry. The runner resumed from saved records after verification. Two in-flight agent calls had no saved result and were repeated. The 120 recorded trials count each planned combination once. Timing and token totals exclude abandoned work. There were no retries of a failed scored retrieval. [Audit of the 120 combinations](audit.json)

The main result is a tie when the repository is current. When a decision is withdrawn, a reliable source can supply the replacement instead of requiring a person to answer. A current local copy did just as well here. The next comparison should measure update lag and access withdrawal across different machines with realistic background traffic.
