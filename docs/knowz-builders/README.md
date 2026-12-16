# Can a coding agent follow project rules it was never told?

15 December 2026 · GPT-6.2 Sol, medium effort · [36 attempts in CSV](attempts.csv) · [Submitted code and run logs](log.json) · [Computed results](summary.json)

**The source of the guidance mattered less than whether the agent actually received it.** All 36 submissions passed the visible smoke tests and one independent command-line check each. All 12 handbook submissions and nine of 12 Knowz submissions met the full contract. Three Knowz submissions had no successful retrieval recorded. They passed the ticket checks and missed every project-specific check. The native group had no access to those records.

## Challenges and sources

These are small, original Node.js adaptations of public challenges. The three project names, starter defects, official records and grading cases are synthetic. No challenge solution was copied. The harness supplies file and stdin handling so each implementation fits in one module. Participants edit real code and can run their own tests before submitting.

| Task | Public basis | Ticket | Additional project requirements |
|---|---|---|---|
| Build Quill | [Coding Challenges, Build Your Own wc Tool](https://codingchallenges.fyi/challenges/challenge-wc/) | Count UTF-8 bytes, words, LF characters and Unicode code points, plus a JSON summary | Worker API, nested counts, schema revision, multiple-flag rejection and safe errors |
| Enhance Aster | [roadmap.sh, Task Tracker](https://roadmap.sh/projects/task-tracker) | Add overdue filtering, retain list and status behavior, validate dates and preserve inputs | Automation API, Los Angeles business date, archive exclusion, order and restricted report fields |
| Fix Orchid | [Exercism, Luhn](https://exercism.org/tracks/javascript/exercises/luhn) | Repair odd-length checksums and reject invalid input while preserving one audit event | Batch API, recorder outage handling, exact event schema and reason codes, restricted audit fields |

The [tickets and handbook](../../scripts/builder-lab/tasks.mjs) are inspectable. Each task has nine ticket checks and five project checks in the [independent grader](../../scripts/builder-lab/checks.mjs). Full acceptance requires all 14 checks, the original smoke suite and an independent launcher test. The 504 hidden checks are correlated assertions across three tasks. They are not 504 independent experiments.

## Results including the delivery failure

| Round | Condition | Ticket / 27 | Project / 15 | Fully accepted / 3 | Median seconds |
|---|---|---:|---:|---:|---:|
| 0 · parallel subagents | Native | 26 | 0 | 0 | 12.82 |
| 0 | Current handbook | 27 | 15 | 3 | 15.08 |
| 0 | Knowz CLI | 27 | 15 | 3 | 15.00 |
| 1 · fresh sessions | Native | 26 | 0 | 0 | 24.42 |
| 1 | Current handbook | 27 | 15 | 3 | 27.20 |
| 1 | Knowz CLI | 27 | 0 | 0 | 23.26 |
| 2 · explicit lookup authorization | Native | 26 | 0 | 0 | 23.93 |
| 2 | Current handbook | 27 | 15 | 3 | 26.73 |
| 2 | Knowz CLI | 27 | 15 | 3 | 28.57 |
| 3 · automatic delivery | Native | 26 | 0 | 0 | 25.33 |
| 3 | Current handbook | 27 | 15 | 3 | 24.77 |
| 3 | Knowz SQLite worker | 27 | 15 | 3 | 24.02 |

### What broke

- **Build.** All four native submissions interpreted the summary as the three default counts. The ticket's phrase “the same counts” could reasonably refer to those three. The test expected four, including characters. This explains all four native ticket misses. Excluding that ambiguous check gives every condition 104/104 on the remaining ticket checks. Native error strings also echoed a supplied flag, contrary to the private rule.
- **Enhancement.** All native implementations missed the reporting time zone and field allowlist. For example, a report shortly after midnight UTC can still belong to the previous business day in Los Angeles. All guided implementations with verified evidence passed the winter and summer boundary cases.
- **Bug fix.** Every implementation fixed the public validation behavior. All native agents omitted the raw identifier from the event but retained the legacy kind and boolean format. The exact field check penalizes that schema difference. Treat it as a contract mismatch, not evidence of an identifier leak.
- **Delivery.** Each project has four approved records covering architecture, rules, owner instructions and policy. The Knowz profile held all 12 plus 24 unrelated notes. The initial lookup preflight matched the handbook bytes in all three projects. Round 1 finished with no successful read log for any Knowz task. The archived command counts cannot distinguish an omitted call from a failed one. A separate diagnostic invocation succeeded. Round 2 explicitly authorized the lookup and its log, and placed a copy of the profile inside each project. All three reads then succeeded. Two variables changed, so the cause remains unresolved.

## Design and economics

Three separate GPT-6.2 Sol subagents worked in parallel without inherited chat history. They each solved build, enhancement and repair in that order. The [assignment matrix](../../scripts/builder-lab/setup.mjs) rotated conditions so each agent saw each problem and each condition once. Their elapsed times came from start and end files. Token usage was unavailable. Handbook use in this round was self-reported.

The 27 additional attempts used Codex CLI 0.175.0 in fresh ephemeral sessions, three concurrent processes per task. Each used the same model and effort with plugins, hooks, apps and further delegation disabled. We rotated task and launch order. CLI wall time includes startup and model interaction. A short portion of rounds 2 and 3 overlapped. Session times and subagent marker times have different boundaries. This experiment has three distinct tasks and changed delivery methods between rounds. The repeated observations cannot establish a throughput or productivity advantage.

In the final round the host retrieved evidence while starting Codex. The handbook and Knowz prompt hashes matched on every task. The [background worker](../../scripts/builder-lab/prefetch.mjs) searched the isolated Knowz SQLite index by project name, resolved full rows, checked vault membership and required the approved content digest before injection. It is a lab implementation for synthetic offline records. It does not verify current server access. The host waits for evidence before submitting the prompt. This overlaps process startup only.

| Final round, three attempts each | Shell commands | Input tokens | Cached input | Uncached input | Output tokens | Sum of process seconds |
|---|---:|---:|---:|---:|---:|---:|
| Native | 17 | 376,142 | 348,429 | 27,713 | 2,284 | 76.36 |
| Handbook | 16 | 334,772 | 320,284 | 14,488 | 2,515 | 77.02 |
| Knowz | 12 | 310,854 | 276,973 | 33,881 | 2,395 | 74.97 |

The six successful manual CLI lookups took 278–291 ms inside the wrapper. The three automatic Knowz reads took 2.74, 5.16 and 7.87 ms from dispatch through host receipt. The timings exclude ingestion and have different instrumentation. Knowz used fewer total input tokens than the handbook in the final round, but more uncached tokens. These totals include harness context. No cost reduction has been demonstrated.

**Recommendation.** Continue with automatic delivery of a small set of approved records. Keep manual lookup for deeper questions. Preserve a visible failure state and require review for work dependent on unavailable policy. Test the same design against a changing handbook, revocation, plausible conflicting records and blind repository issues. Measure refresh effort and cost per accepted compliant change, including failed deliveries. Offline records can remain readable after server access is revoked. The shipped session hook uses explicit record IDs and expiring approval, while this experiment used a fixed search query.

## Reproduction

The saved [log](log.json) includes source for each submission, verdicts, timing, retrieval digests and available usage. The CSV leaves unavailable measurements empty. The following local replay uses macOS sandbox-exec and Node 26.13.1. It requires no provider login, API requests or live vault. It runs all submissions again and checks the recorded grades, handoff digests, computed tables and CSV. It cannot authenticate original timings or model provenance.

```sh
node scripts/builder-lab/results.mjs verify
node --test scripts/knowz-builders.test.mjs
```

To collect new CLI results in a fresh temporary folder, install the CLI in the isolated prefix. The repeat commands use your authenticated Codex installation and send synthetic code and prompts to the model. They can incur charges. Round 0 used separate interactive subagents and is excluded from this rerun.

```sh
npm install --prefix .scratch/continuity --ignore-scripts --no-fund --no-audit @knowzai/cli@0.5.17
root=$(mktemp -d /tmp/knowz-builders.XXXXXXXX)
node scripts/builder-lab/setup.mjs "$root"
for round in 1 2 3; do node scripts/builder-lab/repeat.mjs "$root" "$round" || break; done
node scripts/builder-lab/results.mjs capture "$root" "$root/results" 1 2 3
node scripts/builder-lab/results.mjs verify "$root/results"
```

The runner retains each synthetic workspace under the selected temporary root. For a manual reproduction of round 0 assign the three numbered folders to independent agents. Each should record epoch milliseconds in start.txt before opening each ticket and in end.txt after completing it. Only app.mjs is a submitted source file. Include 0 before the other round numbers when capturing.
