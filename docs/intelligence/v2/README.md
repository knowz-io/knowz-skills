# Knowz retrieval qualification

**Pilot only.** Both Codex and Claude got 59 of 60 previously unseen questions right on one new project. Both correctly withheld all 15 unsupported requests. They missed the same comparison. The frozen run used small, approved collections, native model selection and batched questions. It does not establish accuracy across the hosted platform or a productivity gain.

## What the reader does

The host pins a project, user, destination, profile, vault and the exact offline records approved for model sharing. A compact list of titles and aliases lets the active model nominate up to two candidates. A local index supplies additional candidates up to a total of four. The model sees complete shortlisted records and selects a reference or returns zero for insufficient evidence. The host verifies the current selection again before accepting that reference.

The opt-in [host API](../../../knowz/skills/knowz-auto/scripts/local-evidence.mjs) reads the CLI SQLite store without launching the CLI or making network calls. Use this only for ordinary material approved for offline sharing. Run it in a trusted worker outside the coding thread. Use the existing managed resolver when live access is required. A catalog can itself disclose sensitive information.

```js
import { openLocalEvidence } from './knowz/skills/knowz-auto/scripts/local-evidence.mjs';
import { readerInstruction, routeInstruction } from './knowz/skills/knowz-auto/scripts/semantic.mjs';

const reader = openLocalEvidence({ profile, vault, approved, authorize });
try {
  const directory = await reader.catalog();
  const routes = await host.choose(routeInstruction, safeQuestion, directory);
  const packet = await reader.packet(safeQuestion, { routes });
  const choice = await host.choose(readerInstruction, safeQuestion, packet.records);
  const reference = await packet.resolve(choice);
  // A null reference means there was no supported answer.
} finally {
  reader.close();
}
```

The host supplies the two model interactions, cancellation, authentication and independent code verification. The example makes no model call by itself. `approved` is an ordered list of 1–32 distinct `{id, digest}` pairs. Generate each digest with `fingerprint({id, title, content, aliases})` at explicit review time, with the exact ordered SQLite tags as aliases. Never auto-approve current values at request time. The synchronous `authorize` callback must confirm that this scope and destination still have approval for the entire collection. Bind it outside model input. A failed check closes the reader. Only synchronized rows qualify. A busy database, changed item, wrong scope or expired approval must stop delivery. Old context that has already been sent cannot be recalled. The directory is capped at 3,072 UTF-8 bytes and each question's records at 4,096. Do not split a mandatory policy across these advisory packets.

The standard Claude and Codex skill lookup uses the quicker evidence filter, visible excerpts and scoped tag matching. It does not silently share a directory or launch an extra model. The legacy manual `--cli-local` option can initialize a CLI store and is disallowed for evidence mode. Automatic local reads skip missing, incompatible or busy databases. The separately configured [managed client](../managed-v1.md) checks live permissions and metadata. It does not trust the offline directory as authority.

## Controlled evidence

The original development set contained 80 tasks. Independent authors supplied another 100 and 80. These became development material during iteration. One more author wrote the [60-question holdout](../../../scripts/intelligence/v2/holdout.json) without inspecting implementation or earlier cases. Implementation hashes and the harness were fixed before scoring this last set. All four projects are synthetic. Within each project the queries were balanced across exact, competing, paraphrase and absent. Correct means the single expected source ID, or no source on absent questions. Each model saw titles and aliases for one project and all its questions in a routing call. It then received groups of 20 questions, each with its own candidate list. Labels and expected answers were excluded from prompts. Scoring covers selection alone. Code correctness and answer completeness require separate tests.

| Trial | Original 80 | Second 100 | Third 80 | Unseen 60 |
| --- | ---: | ---: | ---: | ---: |
| Earlier bounded selector | 45 | 46 | 39 | — |
| Full collection, Codex | 80 | 100 | 80 | — |
| Full collection, Claude | 79 | 100 | 80 | — |
| Initial four-record index plus reader, either client | — | 96 | — | — |
| First directory trial, Codex | 78 | 99 | 78 | — |
| First directory trial, Claude | 78 | 100 | 78 | — |
| Frozen directory reader, each client | 80 | 100 | 80 | **59** |

- The old 80-question on-device reader got 64. Different models, context and batching prevent attributing the entire difference to retrieval. The full-collection control is strong. For collections this small it is cheaper in aggregate input tokens. The directory's advantage is a bound on how much detailed content each question exposes.
- First-round errors included dropping the correct subject when the question ruled out another subject. Rechecks reused proposed routes. The frozen run generated fresh routes. Both clients reached 319/320 in aggregate including development material. The 59/60 result is the more useful estimate of generalization. One project, shared questions and correlated misses limit inference. The unverified competitor number supplies no comparable denominator.
- Across the four frozen batches, Codex reported 349,882 input tokens including cached input over 177.1 summed invocation seconds. Claude reported 233,702 over 92.2 seconds. Different clients account differently. Twelve separate questions per client on the earlier indexed path all passed. Those separate invocations took 27.8 and 15.9 seconds in aggregate. Do not divide batched time by the question count to estimate interactive latency.
- A deterministic proxy that counts the very first raw search hit as an answer is much weaker. On the 60 unseen questions the ordinary local CLI returned 41 correct, the identifier evidence option 40, the ordinary skill 42 and its evidence option 40. None of these search lists reliably recognizes unanswerable questions. These modes produce leads. Keep the evidence flag for symbol-sensitive tasks. Do not promote the index alone into an answerer.
- The [SQLite replay](local.json) uses the actual platform store and both scoped readers. It checks candidate sizes and final selections with recorded model responses. It measures lookup and revalidation without model or CLI startup. The eight separate process smoke checks used both CLI commands and both plugin copies. They exercised an authorized match and a missing identifier alongside wrong-vault and near-prefix distractors. Observed process wall times were 285–297 ms for the CLI and 82–84 ms for the helpers in one warm run.
- [Historical repairs](../history/README.md) included three reference fixes and two agent repair tasks. The unaided clients passed 2/4, prompted MCP 4/4 and a direct owner rule 4/4. MCP used 2.74 times the direct input tokens. This pilot measures access to a missing rule. It cannot establish a benefit over equally informed local memory.

## After opening the holdout

The shared miss concerned a recording described as a “128-frame pass”. Both clients nominated the right title, but the parser required the exact hyphenated token. The rule said “128 recorded frames”, so the host suppressed the record. Numeric quantities followed by a lowercase word now permit prose. Explicit quotes, ticket-style identifiers and dotted versions retain their literal constraints. A regression test covers quantities and protected counterexamples.

New route and reader invocations following that change returned **60/60 for each agent** on the now-seen set and **80/80 each** on the original development set. On the other 180 development questions every proposed packet matched the previous candidate order with the same routes. The [post-fix replay](local-post.json) checks the actual command-line store with the updated responses. On the 60 questions, raw evidence-filtered skill first hits changed from 40 to 41. The native route and reader invocations summed to 29.8 seconds and 67,244 input tokens on Codex and 16.7 seconds and 42,038 input tokens on Claude. The offline SQLite median for **only** constructing and checking a packet plus resolving a recorded selection was under 0.6 ms for both. No claim of 100% unseen accuracy follows.

## Platform and continuity

Platform branch `codex/agent-retrieval` contains `aa1c9c1878` and `9f47916999`. The CLI source lives in the platform repository. GET knowledge search now ranks scoped matches before limiting results. Eight adversarial first-result fixtures went from zero to eight correct. On SQLite with 1,000 notes the wider three-term selection took 1.087 ms versus 0.338 ms. A separate 250,000-character scoring example allocated 808 bytes versus 1,000,936. These are different operations. PostgreSQL translation passed. Live PostgreSQL latency remains unknown.

The largest local gain came from removing vault-wide membership enumeration in vector search and batching item reads. On fully indexed synthetic SQLite stores, four-result hybrid medians fell from 0.473 to 0.224 ms at 1k, 18.54 to 2.90 ms at 100k, and 315.56 to 29.51 ms at 1M. Four-dimensional inputs and only twelve timed samples at 1M limit the result. A sparse 1M-entry case with just 1k indexed fell from 253.59 to 0.254 ms. The latter isolates a removed scan. It is unsuitable as a general speedup claim. See platform `cli/docs/testing.md` and `cli/scripts/retrieval-bench.mjs`.

Verification included 229 passing tests in the skills and harness suite on Node 26, 56 targeted tests on Node 22, platform surface validation, a CLI TypeScript build, lint for changed TypeScript and 43 targeted CLI tests. The final focused .NET rerun passed 23 repository and 38 API tests including security sentinels. The separate managed service bridge passed one end-to-end fixture. These are overlapping checks on different layers.

The [replica transcript](replicas.txt) comes from the managed team's separate development API at `88fadfebb9`. The fixture authenticates an ephemeral binding in .NET TestServer. A restricted stdin bridge forwards the Node adapter's requests through that authenticated client. Two ready replicas share test databases, a key ring and a simulated clock. Fresh Node processes reopen a private checkpoint on the same Mac. Each of five withdrawals interrupted the client after the server response and before persistence. The other replica replayed a delete, the next read was denied, and four reapprovals supplied later revisions. Final session revocation denied another pull. A first run against a cold second replica hit a broken pipe. The passing run initializes both replicas before applying the unchanged 1.5 s client deadline. Propagation timings are in-process observations. This does not exercise physical hosts, a real WAN, hosted tenant setup, independent device storage or production credential transport.

## Decision and independent review

**Hold the enterprise release.** The [25-check review](review-history.md) identified missing critical evidence, which vetoes the 9.2 target. A separate code reviewer then reproduced a stale multi-item delivery with a simulated withdrawal, flagged the write-capable fallback and implicit database driver, and found that interleaved tasks evaded duplicate suppression. The v1 adapter now withholds multiple items before any network call. The automatic skill uses the read-only store boundary. Evidence mode pins SQLite, and the delivery client retains only a bounded set of 128 recent task fingerprints for duplicate detection after reauthorization. Tests cover these changes. The reviews were developmental and covered different revisions. They cannot serve as two signed assessments of one frozen release.

The next priority is to offer the directory through an authorized native tool session and compare it with equally informed native memory. Keep ranking, directory sharing, access enforcement and model latency separate. A live test needs an enabled pilot, two independent hosts and identities, distinct stores, an atomic server snapshot for policy sets and measured permission withdrawal. Then run the agreed sealed search evaluation (600 or more questions across 20 or more projects), the 36-ticket six-repository coding comparison, realistic production embeddings and concurrent agents through a 24-hour soak, recovery drills and 30 days of service evidence. Report cold starts, cost per accepted outcome, owner effort to keep rules current and confidence intervals by project. The current evidence does not justify comparative marketing claims.

## Reproduce without hosted access

Use the skills worktree root and a built platform worktree in `PLATFORM`. In the platform CLI workspace run `pnpm exec tsc -b` first.

```sh
node scripts/intelligence/v2/audit.mjs
node scripts/intelligence/v2/cli-smoke.mjs "$PLATFORM"
node scripts/intelligence/v2/local.mjs "$PLATFORM"
node --test scripts/knowz-{intelligence,semantic,evidence,managed,delivery,lookup,local-search}.test.mjs scripts/intelligence/history/evidence.test.mjs
```

[Archived scores](scores.json) retain the original denominators. The [frozen hashes](frozen.sha256) correspond to skills commit `e0d64b4`. Rebuild the initial trial there. To run new synthetic model trials, use an empty output directory and `node scripts/intelligence/v2/bounded.mjs scripts/intelligence/v2/holdout.json OUT codex routed --synthetic-only` and repeat for Claude. This invokes subscribed clients. Never substitute real notes.

The development service test requires the managed branch source in `PRODUCER` and .NET 10. Use a fresh disposable directory each time. Keep raw test output private.

```sh
mkdir -p .scratch/producer
git -C "$PRODUCER" archive 88fadfebb9 tests src selfhosted scripts docs/CLIENT_INTEGRATION_GUIDE.md Directory.Build.props Directory.Build.targets global.json nuget.config Knowz.sln | tar xf - -C .scratch/producer
cd .scratch/producer
dotnet restore tests/Knowz.API.Tests --ignore-failed-sources -p:NuGetAudit=false > ../restore.log
python3 ../../scripts/intelligence/v2/bridge.py
KNOWZ_STUDY_NODE="$(command -v node)" KNOWZ_STUDY_SCRIPT="$PWD/../../scripts/intelligence/v2/probe.mjs" dotnet test tests/Knowz.API.Tests --no-restore --filter FullyQualifiedName~Decision_feed_recovers --logger 'console;verbosity=detailed' > ../bridge.log
```
