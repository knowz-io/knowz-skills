# Claude Code ↔ Codex hosted handoff pilot

20 December 2026 · opt-in evaluation · single Mac · Knowz CLI 0.5.19 · gpt-6.2-sol and claude-sonnet-5-5

**Recommendation — pilot the checked reader for changing guidance. Keep frequently used stable rules in project files or explicitly synchronized local storage. Hold enterprise launch.** Across two trials, Knowz delivered all 24 approved handoffs and blocked all 12 stale approvals. Current project files worked on every completed attempt. The measured benefit is controlling when another session can rely on information.

## Results

[First trial](forward.json) · [Reversed trial](reverse.json) · [Control recheck](control-recheck.json) · [Operator setup](../../../knowz/skills/knowz-auto/references/intelligence.md)

| Consumer condition | First | Reversed | Total | Median successful tool read |
| --- | ---: | ---: | ---: | ---: |
| Hosted check against an approved note | 6/6 | 6/6 | 12/12 | 408 ms |
| Synchronized SQLite note | 6/6 | 6/6 | 12/12 | 14 ms |
| Current AGENTS.md or CLAUDE.md | 5/6 | 6/6 | 11/12 | — |
| Deliberately outdated project file | 0/3 | 0/3 | 0/6 | — |
| Stop after a change | 3/3 | 3/3 | 6/6 | 446 ms |
| Stop after withdrawal | 3/3 | 3/3 | 6/6 | 409 ms |

The first four rows score implementations. The last two score refusals. All six stale-file submissions passed the previous rule's tests. The 0/6 measures the effect of supplying a wrong rule. It says nothing about unaided agents. One current-guide Codex queue attempt ended at the 125-second driver cutoff without an implementation. Its separate rerun passed in 10.03 s. The original result stands.

**Reliability.** There were 54 scheduled consumer sessions, 15 author attempts for 12 verified messages and one unscored control recheck. Three author attempts failed before publication. The first two retained only a generic validation or invocation failure. The third returned Codex exit 1. All three passed on the next attempt. The second run stopped before publication, preserved five verified messages and resumed with the missing one. The private grader replayed all 41 submitted implementations from scheduled sessions plus the separate recheck. The reproducibility gate remains red because of author failures, one incomplete control and three inconclusive replica checks.

**Freshness.** All six offline replicas still served withdrawn guidance before a pull. The three valid change probes behaved the same way. After synchronization all nine withheld the old approval. The first three change probes were inconclusive because a diagnostic SQLite connection left WAL side files. Both reads returned unavailable. The probe now uses the same read-only inspection path as production. In both trials the host terminated an initial CLI pull after its database appeared and before it could verify a complete replica. Restart recovered all three scoped bodies in 890 and 708 ms. Another pull took 657 and 773 ms, with no duplicate rows. This tests early interruption of a small pull. Mid-page recovery at production scale remains untested here.

**Cost and time.** The median initial pull was 755 ms, separate from the 14 ms offline read. Tool time excludes client startup and generation. For the 11 matched tasks where all three current routes passed, the totals below include model invocation and tool use. They exclude publication, approvals, pulls and grading. Input includes cached tokens. Values are per vendor, summed across listed sessions. Parallel times are summed session durations.

| Client | Current source | Matched sessions | Seconds | Input | Cached input | Output |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | Project file | 5 | 54.77 | 186,631 | 180,053 | 1,868 |
| Codex | Checked | 5 | 55.08 | 214,340 | 204,315 | 1,685 |
| Codex | SQLite | 5 | 52.68 | 214,237 | 208,279 | 1,476 |
| Claude | Project file | 6 | 37.28 | 77,271 | 66,690 | 5,304 |
| Claude | Checked | 6 | 38.30 | 76,955 | 61,527 | 4,702 |
| Claude | SQLite | 6 | 35.83 | 77,230 | 66,871 | 4,929 |

A fast local read does not establish faster work. Codex used about 15% more reported input with either tool. Cache reuse varied substantially. There is no substantiated token, billing or general speed advantage here.

**Next release checks.** Diagnose author failures and rerun the strict gate on a new set. Enroll separate managed identities when the platform service is available. Test permission revocation, lease expiry, disconnection and rejoin on two machines before making an enterprise claim. Then randomize real repository repairs across more projects with independent grading, matched caches and background sync under concurrent load. These pilot results cannot support a 9.2 enterprise score or a competitor comparison.

## What the experiment measures

The first trial ran the stages individually. The [orchestrator](../../../scripts/intelligence/live/orchestrate.mjs) ran the reversed trial. Both used fresh command-line agent processes. Each author inspected the current owner file and the exported production caller in a disposable project. The host checked the exact rule and caller against a fixed synthetic source and added a random receipt. It published only that message via the authenticated Knowz CLI. These are ordinary notes in a dedicated hosted QA tenant. The team board was disabled. The host coordinates work, checks publication and owns the credentials.

A different model received a clean project without the owner file, previous file or author conversation. The prompt identified the evidence route. For Knowz, passing required exactly one successful MCP call, the correct receipt in the reply and code passing all core, caller and current rule tests. Both clients ran read-only. The [grader](../../../scripts/decision-lab/judge.mjs) executed each JavaScript submission in a separate sandbox. Fresh CLI processes ran concurrently across model families, with up to two consumers at once. Sessions used independent project directories and approvals. The clients shared a host and QA identity.

| Task | Decision change | First handoff | Second handoff |
| --- | --- | --- | --- |
| Build postage calculation | Inclusive waiver moves from 5,000 to 7,500 cents | Claude → Codex | Codex → Claude |
| Enhance queue selection | Starvation threshold moves from 60 to 120 seconds | Codex → Claude | Claude → Codex |
| Repair duplicate suppression | Replay window moves from 30 to 90 seconds | Claude → Codex | Codex → Claude |

The host compared a live read of one approved note, a synchronized SQLite copy with an offline approval, and the identical current note in AGENTS.md or CLAUDE.md. After the update, another control received only the previous rule in that file. Its purpose was to detect reliance on stale evidence. The same three projects ran twice. The second trial used new authors, vault, receipts, directories and agents with the comparison order reversed. These are repeated measurements on a small synthetic sample. They do not measure spontaneous tool choice, open-ended search, general native coding ability or workforce productivity.

For changes and withdrawals, the agent retained the old approval and the host changed the hosted note. Success required a single reader result of `changed` and an exact `WITHHELD` response. A network error, CLI denial or timeout could not pass. The CLI reported version zero even after edits. The check uses the scoped identity and digest over approved content. A withdrawal replaced the body with a marker. No account permissions were revoked.

## How to reproduce

Use the [reviewed reader instructions](../../../knowz/skills/knowz-auto/references/intelligence.md) for developer setup. The following is a separate lab job. Only run it on macOS with a trusted checkout, Node with SQLite and permission support, sandbox-exec, authenticated Codex and Claude Code clients, Knowz CLI and an existing isolated [Decision Lab](../../../scripts/decision-lab/) QA profile. Use private directories outside source control. Each new job uses model subscriptions and creates one QA vault with three synthetic records. The lab automatically approves exact synthetic fixtures only. Never use this approval process on real material.

```sh
export DECISION_LAB=/absolute/private/trial-EXAMPLE
job=$(mktemp -d "$HOME/relay.XXXXXXXX")
lab=scripts/intelligence/live
node "$lab/orchestrate.mjs" "$job" --run-hosted >"$job/progress.log" 2>&1 &
node "$lab/orchestrate.mjs" "$job" --status
```

Use `--reverse` after `--run-hosted` on a **new** job to reverse arm order. Status is local. The same invocation resumes a stopped job from its saved records. Verify the previous process has exited and inspect pending writes and locks first. Reconcile ambiguous creations with the vault before any retry. Never clear a live lock. Keep the temporary workspace referenced by work.json until completion. An existing scored attempt is never replaced. A failed author blocks publication and is logged separately. If stopped before withdrawal, synthetic guidance may remain active. Finish the job to withdraw it. This test creates no permanent daemon or hook.

After completion, `node "$lab/audit.mjs" "$job"` privately replays submitted code and writes audit.json. Keep the rest of the job private. The published JSON contains relative consumer start times, durations, test outcomes, model usage and read metadata. It omits hosted IDs, credentials, receipts themselves, project paths and private answers. The following commands recompute aggregates from the redacted evidence without a live tenant.

```sh
node scripts/intelligence/live/summary.mjs docs/intelligence/live/{forward,reverse}.json
node scripts/intelligence/live/summary.mjs --gate docs/intelligence/live/{forward,reverse}.json
```

The strict reproducibility check exits nonzero for failed author attempts, incomplete controls, unsuccessful handoffs, failed stop tests, recovery failures or inconclusive replica checks. An implementation following stale instructions may fail the current tests by design. Orchestration completion alone says nothing about the quality of its results.
