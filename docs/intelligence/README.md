# Knowz Intelligence · Workstream A

**Decision — offer the reviewed reader as a local pilot. Keep experimental retrieval disabled by default.** Branch codex/knowz-intelligence starts from fe9a243 (0.18.1). This work has no enterprise release approval and earns no 9.2 rating. It installs no hook or background service. [Operator instructions](../../knowz/skills/knowz-auto/references/intelligence.md) · [Execution ledger](sequence.json) · [Recomputed scores](audit.json)

## Latest evaluation

[Hosted Claude Code and Codex handoffs](live/README.md) exercise real CLI publication, independent implementations, changed approvals, withdrawal and interrupted pulls. The opt-in checked MCP route verifies a single approved handoff whenever the tool is called. Offline readers can serve stale content until synchronization.

[Retrieval and platform qualification](v2/README.md) covers the later candidate, the unseen test and its subsequent correction, [managed change tracking](managed-v1.md), [historical repair trials](history/README.md), CLI scaling and the remaining enterprise gates. The earlier checkpoints below record the original experiments. The newer skill applies an evidence filter when explicitly selected. Automatic offline reads fail closed if the store cannot be safely opened.

## What changed for developers

- In offline mode, the opt-in MCP reader returns the whole synchronized selection from an already approved project, without asking the model to compose a query. It has one tool with no arguments, no writes and no network. File, profile, vault, expiry and content are checked on each call. A fresh process or a changed project cannot inherit a broader grant. The tool cannot prove current hosted permission. Use a live authority when that matters.
- A host can keep one reader per project and launch it beside code inspection. The local deadline is at most 350 ms. A managed host may supply its own trusted live resolver with a 1.5 s ceiling. The helper suppresses repeated delivery of an unchanged packet for the same task after checking eligibility. It cancels superseded work, rejects late responses and never splits a rule from its exceptions. The stdio tool treats each request as a fresh task because it lacks a trustworthy cross-call task identity.
- The [memory worker](memory.md) preserves previously acknowledged state when a note becomes unreadable or too large. It records held entries separately, coalesces changes and rejects stale reviews after recovery. The first scan is still a baseline. No automatic publishing.
- The [caller helper](graph.md) inspects explicit JS, TS and TSX files without executing repository modules. The manually checked JavaScript sample matched 18 positive and 59 negative file/export pairs. The existing import control tied on that sample. Additional synthetic tests exercise renamed imports, re-exports, shadowing and stale snapshots. No .NET or compiler-wide claim.
- New ranking code is experimental. The command-line topic filter is an optional advisory filter over the approved bundle only. It never authorizes access or selects a subset. The MCP tool uses the complete reviewed path. Ordinary discovery and the external plugin configuration are unchanged.

## Real client trials

Twelve fresh read-only coding sessions used the repository Decision Lab driver, Claude Code with claude-sonnet-5-5 and Codex with gpt-6.2-sol. The submitted JavaScript ran under the existing sandboxed grader. The owner rule was available in every comparison arm. The ticket gave a locator through README.md. We measured guided use, excluding spontaneous discovery, production plugin activation and real hosted writes.

| Current queue rule source | Claude | Codex | Claude wall time | Codex wall time |
|---|---|---|---:|---:|
| Repository document | Pass | Pass | 7.64 s | 17.00 s |
| Maintained CLAUDE.md or AGENTS.md | Pass | Pass | 7.63 s | 15.25 s |
| Knowz reviewed note via MCP | Pass | Pass | 7.45 s | 14.57 s |

[Six comparison submissions](clients.jsonl) used a minimal test-only stdio wrapper over the reviewed worker. The [six follow-up submissions](handoff.jsonl) used the packaged server handler. Each fresh consumer received the [other client's previously recorded note](../decision-lab/runs.json) in a synthetic v8 SQLite profile. Only the revision-two repository arm's note was used. The fixture simulated synchronization and local approval, and retained revision one as stale context in the repository. The consumer received the task and location of the rule. No answer was pasted into the task prompt.

| Originating note → new consumer | Postage build | Queue enhancement | Deduplication repair |
|---|---|---|---|
| Claude → Codex | Pass | Pass | Pass |
| Codex → Claude | Pass | Pass | Pass |

Every consumer invoked the reader once. All 12 submissions passed basic functionality, compatibility and current-rule boundary tests. The recorded “other” field scores obsolete examples and does not contribute to acceptance. The coding trials preceded the final change to use the shared SQLite guard. Protocol checks were repeated after that change. No tests here prove network propagation, enterprise isolation or the time saved maintaining a rule.

**Economics.** The six Claude replies reported a combined USD 0.17144 in model cost estimates. Codex reported token usage without a comparable dollar figure. On the queue task Codex reported 71,847 input tokens including 68,365 cached with Knowz versus 42,550 including 39,421 cached with a guide. A short payload does not guarantee a shorter model transcript. One attempt per condition, unequal cache state and shared hardware preclude a productivity or cost-saving claim. Keep short current instructions for simple single-project cases.

## Search and abstention

[Development data](development.json) used the other workstream's six public synthetic projects. The result for the bounded selector was 24/24 exact, 23/24 competing, 7/24 paraphrase within four and 20/24 correct empty. The [on-device reader](reader-development.json) reached 23, 22, 19 and 20 respectively using one answer. It improved paraphrases from 15/24 in the first prompt attempt, with a drop from 22/24 correct empty. The six projects are tuning data. The sealed qualification split was never opened.

A fresh evaluator supplied a separate [80-question coding set](../../scripts/intelligence/independent.json) with 20 records in one project. The evaluation freezes the selector and on-device prompt before grading. Each positive below requires the **first** result. Each absent case requires an empty response. An unavailable reader is a failure. Literal matching checks full titles and aliases in the query. Only the selector and reader get access to body text for matching.

| Method | Exact /20 | Competing /20 | Paraphrase /20 | Correct empty /20 | Total /80 |
|---|---:|---:|---:|---:|---:|
| Full literal title or alias | 15 | 2 | 0 | 20 | 37 |
| Bounded selector | 20 | 15 | 5 | 5 | 45 |
| Selector plus local sentence embeddings | 20 | 13 | 7 | 5 | 45 |
| Local language model | 16 | 16 | 16 | 16 | 64 |
| Same model plus second-pass check, exploratory | 16 | 8 | 12 | 19 | 55 |

The independent author did not inspect the implementation before creating the fixture. This is still one small development challenge. [Ranked results](independent.json) · [Local model](reader-independent.json) · [Post-hoc verification](verification.json). The embedding path reached 13/20 paraphrases at four, versus 8/20 for the bounded selector. Both supplied irrelevant candidates on 15/20 absent questions. The language model had one unavailable result and took about 1,034 ms at p95 per question on the coding set. The extra check withheld more real answers than it corrected. Neither model is enabled on the coding path. No customer text was sent to a model in these experiments.

The next search experiment should require independently verified coverage of the requested detail. Measure the trade-off between answering and abstaining on new projects. A relevant topic alone cannot answer a missing limit, date or exception. Avoid tuning rejection thresholds against the final holdout.

## Runtime and integration

[Performance and continuity](runtime.json) measured two processes per distribution with separate temporary homes on one Apple silicon Mac. Each profile contained one eligible note and 99,999 unrelated records. A known primary key was selected. There was no full-text scan, live lookup, client model or simultaneous load.

| Measurement | Observed |
|---|---:|
| Warm sequential calls | 1,000 |
| Median / p95 / p99 | 0.44 / 0.67 / 0.77 ms |
| First read after handshake, four samples | 12.0–13.1 ms |
| Fresh launch through handshake and first reply, 30 samples p95 | 100.17 ms |

Changed and unsynced notes were withheld. A second disconnected client continued to return its old approved version before the fixture applied the update. This is a real limitation of offline delivery. Once updated, both clients needed renewed approval. Forgetting one approval left the other intact. No live change feed was invoked. The [managed composition check](managed.json) ran Workstream B's actual decision resolver using synthetic authority callbacks. It verified complete transfer and duplicate suppression after live-style revalidation, then withheld inactive identity, denied sharing, wrong tenant and changed content.

Independent review found a duplicate-key JSON ambiguity and missing type checks in the managed adapter. Regression tests reproduced both and now verify canonical payloads, bounded evidence, source and revision checks, exception arrays and deadline handling. Literal identifier punctuation and negative alias matching were corrected after freezing the evaluation. The recorded evaluation belongs to commit 9b1e5b3. No result from a modified selector is presented as a new blind trial.

The original reviewed SQLite reader created WAL sidecars even on a read-only connection. A new regression demonstrated this before the fix. Commit 3aa11ba integrates Workstream B's exact store helper and packet reader in this isolated branch. Reuse the other workstream's full guidance implementation when integrating. Preserve its readiness, policy and destination checks. The managed application, primary checkout, execution journal, installed client settings and release channels were left alone.

## Reproduction and resumption

Use a trusted checkout. The first three commands read local records, regrade stored code in a macOS sandbox, and run a new disposable timing fixture respectively. No model quota is required for these commands.

```sh
node scripts/intelligence/status.mjs
node scripts/intelligence/audit.mjs
node scripts/intelligence/continuity.mjs
node --test scripts/knowz-{delivery,intelligence,callers,memory}.test.mjs
node scripts/validate-platform-surfaces.mjs
node --test --test-concurrency=3 scripts/*.test.mjs scripts/decision-lab/lab.test.mjs scripts/decision-lab/scale/scale.test.mjs
```

For a trusted sibling checkout carrying the Workstream B candidate, run `node scripts/intelligence/managed-check.mjs /absolute/path/to/knowz-skills`. The command imports that checkout's decision module. Review its hashes before use. The delivery adapter accepts trusted host callbacks only. It does not authenticate a managed principal itself.

From the frozen 9b1e5b3 checkout, verify [file hashes](freeze.sha256) with `shasum -a 256 -c docs/intelligence/freeze.sha256`. The development fixtures are available separately under Workstream B's scripts/decision-lab/relevance/dev. For the independent set, run the following with Swift and the installed Apple on-device models on macOS 26 or later. Model behavior and availability vary by OS build. Use only synthetic data.

```sh
tmp=$(mktemp -d)
swiftc -O scripts/intelligence/embedding.swift -o "$tmp/embed"
swiftc -O scripts/intelligence/reader.swift -o "$tmp/reader"
node scripts/intelligence/evaluate.mjs scripts/intelligence/independent.json "$tmp/embed"
node scripts/intelligence/local-reader.mjs scripts/intelligence/independent.json "$tmp/reader"
```

The post-hoc check uses the later verify.swift and verify.mjs files with the same compile and binary-argument pattern. The client driver requires macOS, sandbox-exec, Node 26, authenticated subscription clients and explicit quota approval. Its --run-six and --handoff-six switches each start six sessions. The current driver uses the packaged server handler in both arms. Never run it in CI by default.

**Next integration gate.** The operator must confirm Workstream B's approval and revocation service is enabled for the pilot. Repeat on separate machines and identities with a real change feed, signed-off scopes, permission withdrawal, offline reconnect and interrupted writes. Re-run the broader enterprise evaluation with a new candidate and authorized resources. The independent [sequence](sequence.json) records every outstanding dependency. No continuation task or scheduled worker was installed.

## Integration checkpoint

The release branch suite passed 196/196 on Node 26.13.1 with the candidate applied. The targeted delivery, intelligence, caller and memory suite passed 28/28 on Node 22.23.2. Manifest, relay, Antigravity and platform validators passed. A disposable standalone checkout at 61ad767 produced an npm tarball with matching helper and reference directories. Its four installer lifecycle tests passed. This was a rehearsal under the existing version number. No public package was replaced.

A separate dry run overlaid the managed team's helper files onto 59ab4f1 in a scratch archive, preserving both working directories. The first run lacked the other team's historical repairs fixture. Supplying that fixture allowed all 19 combined decision, delivery and ranking tests to pass. [Overlay fingerprints](combined.sha256) identify the exact mixed files. [Combined continuity run](combined-runtime.json) repeated the 1,000 local reads and the changed, unsynced, reapproved and forgotten cases. This is component compatibility evidence. No authority service, production secrets or managed rollout were enabled.
