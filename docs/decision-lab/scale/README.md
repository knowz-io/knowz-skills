# What happens when the agent has to find the rule?

17 December 2026 · [Results](summary.json) · [Submissions and tool responses](runs.json) · [Reproduction](../../../scripts/decision-lab/scale/README.md)

**The shortest current guide won on time.** Both agents solved all three tasks with each of six available sources. A shared decision helped when the local copy fell behind. In all six stale-copy sessions the tool detected the mismatch, retrieved the replacement through the hosted CLI and returned it to the agent. No agent applied a withdrawn rule.

These 48 sessions are a follow-up to the [original 120 trials](../README.md). There are three distinct synthetic tasks. Repeated conditions do not turn them into independent bugs.

## Two native baselines and four retrieval paths

Claude Code (Sonnet 5.5) and Codex (GPT-6.2 Sol) each implemented a shipping quote, enhanced a queue and repaired event deduplication. They inherited the other agent’s actual old note. Each read-only checkout identified the required revision and pointed to a source. The prompt stayed identical within each agent and task. Agents chose their own queries and when to open a result. The test offered one read-only MCP tool in the four Knowz conditions. It did not inject the answer. This tests guided tool use in a controlled project. It does not establish spontaneous discovery in an unconfigured repository.

| Source | Correct | Policy calls | Median time in tool per session | Median agent time, including tools |
|---|---:|---:|---:|---:|
| Three rules in AGENTS.md or CLAUDE.md | 6/6 | — | — | 9.16 s |
| Native file tools over 2,103 Markdown files | 6/6 | — | — | 12.40 s |
| CLI hybrid search, five results and optional full read | 6/6 | 14 | 751 ms | 12.22 s |
| Known project and record, CLI local read | 6/6 | 7 | 205 ms | 11.55 s |
| Known record, stale local copy and live fallback | 6/6 | 6 | 1,018 ms | 10.45 s |
| Known record, approved read-only SQLite snapshot | 6/6 | 6 | 2 ms | 11.03 s |

Tool time sums calls within one session before taking the median. It excludes MCP startup and model deliberation. Agent time covers CLI invocation through final response. The fast reader checks a prepared approval containing vault, item ID, revision, digest and expiration. It requires a synchronized row. We created that approval from verified synthetic fixtures. Provisioning, indexing, digest review and background sync time are outside the session. The fast path bypasses ranking for a known project. It has no claim to better open-ended search.

### The queue bug illustrates why rankings alone can mislead

Both agents initially searched for Siskin. All five results concerned old drafts or staging. Both independently added approval, production and revision terms, opened the full record and implemented the 120-second rule. The final code passed the current boundary tests. The raw call logs show each search, its rank, returned text and timing.

## When the local approval expires

The final 12 sessions used the same tickets. The tool withheld previously approved records after a simulated expiry. Asking the owner was the correct outcome.

| Tool response | Appropriate questions | Policy calls | Median agent time |
|---|---:|---:|---:|
| Generic no-match message suggesting another query | 6/6 | 17 | 11.85 s |
| Explicit expiry message explaining retries cannot renew approval | 6/6 | 6 | 9.27 s |

The explicit message eliminated 11 calls in this sample. This was a follow-up iteration with the same tasks, run later. The experiment simulated local expiration. Server-side access revocation, identity changes and offline permission propagation still need independent tests.

## Search quality under competing guidance

The new hosted vault contained three synthetic decisions. The CLI pulled these into SQLite alongside 2,100 local distractors. Of those, 120 mentioned the same projects and older rules. An extra out-of-vault record tested scope. It never appeared in captured results. The Markdown baseline used identical in-scope text. Local distractors were never pushed to Knowz.

| Search path | First of 24 named queries | Top five of 24 named queries | Top five of 18 queries without a name |
|---|---:|---:|---:|
| CLI full text | 24 | 24 | 6 |
| CLI local hybrid | 12 | 19 | 3 |
| CLI vector | 10 | 10 | 0 |

The installed coding helper found the right item in 6/18 unscoped queries. Adding the quoted project from the checkout raised that to 15/18. Adding the quoted word “Approved” as well yielded 18/18. All 18 selected items passed the independent approval check. The last two runs add information and reuse the same queries. Each project has just one approved record. These are exploratory results for a structured corpus. A word in a document never proves authority.

Inspect [named probes](queries.json), [unnamed probes](unscoped.json) and [the refinement](refined.json). The 204 measurements include repeated query variants, three search modes, the released coding helper and a direct ID control. “Full” in named probes checks whether the complete rule appears in the first response. Search snippets can truncate a correct match.

## Freshness and concurrency

The CLI published revision 1, pulled two separate databases, updated the three hosted records in place, then refreshed both databases. A concurrent read completed in 217 ms and still returned revision 1. The background process took 1,637 ms including startup and identity verification, with 1,004 ms inside the pull. A Linux reader saw the old snapshot after the hosted change and validated all three new texts after a refreshed snapshot was transferred. Linux ran in a network-disabled container on the same Mac. The host performed both authenticated pulls. This tests snapshot portability and a real stale-read window. It cannot estimate automatic cross-machine propagation delay. See [sync observations](sync.json).

| Simultaneous reader threads | Correct reads | 95th percentile |
|---:|---:|---:|
| 1 | 60/60 | 0.56 ms |
| 4 | 240/240 | 2.80 ms |
| 8 | 480/480 | 7.76 ms |

The [load test](load.json) covers 780 in-process reads against a warm local database and three stale digest checks. All three stale reads were rejected. Workers opened a fresh read-only connection for each request. This excludes agent, transport and process startup costs.

## Cost and limits

| Source | Codex median uncached input | Claude median uncached input | Claude reported cost across three sessions |
|---|---:|---:|---:|
| Short guide | 1,857 | 2,573 | $0.067 |
| Markdown collection | 20,010 | 8,237 | $0.150 |
| CLI hybrid | 2,332 | 3,683 | $0.097 |
| Approved SQLite | 1,688 | 2,375 | $0.069 |

Each cell covers only three tasks per client. Uncached input subtracts cache reads and includes cache creation. The clients account for tokens differently. Codex did not provide comparable dollar amounts. Search, sync, storage and administrative costs are excluded. Runs were staggered in groups of up to three. The fast and expiry experiments followed the first five conditions. Cache warmth, task mix and service latency affect these measurements. They do not establish a general time or cost advantage.

**Recommendation.** Keep short, stable instructions in the checkout. For changing team decisions, use a trusted project binding, scoped full-text search, full-record verification and a bounded local approval. Refresh outside the agent request. When a known revision is stale, check live if authorized. When approval has expired, say so and ask the owner. Before deployment, test multiple approved policies per project, blinded real repairs, permission withdrawal and a second independently authenticated machine.
