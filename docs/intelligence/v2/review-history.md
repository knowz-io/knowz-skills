# Enterprise qualification evidence review

**Hold. No defensible score.** The 9.2 threshold requires every dimension at or above 9.0, two independent reviewers of the same frozen release and no veto. Critical evidence is incomplete, which itself triggers a veto. No combined build or release-level operating envelope was supplied. Missing evidence does not establish a product defect, and successful local checks cannot certify a hosted deployment.

## Scope and independence

Review cut at 2026-12-20 07:13 UTC. The intelligence checkout was at `fd7481c381ea7de68d991e0a19499c8eb5138b6b`. [Recorded results](../README.md) span several earlier revisions. The managed checkout was at `eb03bed55ed2b6f081c5e443b97fbc555d1b7699` with uncommitted documents. Fingerprints below identify the reviewed files under its docs/enterprise-agent-plan directory.

| File | SHA-256 |
|---|---|
| SCORECARD.md | 7fcd7c88930a3f3eaaaea3f51799da82d987c07f04e990dd61c08da42bb284d5 |
| P2-DECISION.md | b7352307077e5deaadd1cde8dbbde05e9e932de3a3aaec3691d3eee33cfcaf14 |
| PILOT.md | 505e0c9737766b9fc31781697909ef0c1ab4d3ffb7f9ecaf90ef1371f608f71d |

This is an evidence review by the author of the [historical pilot](../history/README.md), independent of the retrieval implementation. The author cannot serve as a blind grader of those repair tasks. No sealed questions, other reviewer scores or unpublished model predictions were used. The review excludes in-progress v2 experiments without frozen results. No sign-off or baseline rerating is possible.

## Evidence against the 25 checks

Every cell below lacks qualifying release evidence. A missing check or missed threshold earns no credit. No isolated minor deficiency justified partial credit. The table records why points were withheld, without converting an unfrozen collection of pilots into a release score.

| Dimension | Check | Result and gap |
|---|---|---|
| Correctness | Exact and symbols | The [on-device reader](../audit.json) returned 16/20 exact including one unavailable attempt in the denominator. The selector reached 20/20 on the same single project. Neither covers 150 sealed exact items or 20 projects. |
| Correctness | Paraphrase and abstention | The reader returned 16/20 paraphrases and answered 4/20 absent queries. Its 20% irrelevant rate exceeds 2%. The embedding path reached 13/20 paraphrases at four. |
| Correctness | Current rules and exceptions | Reader competing-version accuracy was 16/20 against 90% required. [Managed checks](../managed.json) do not supply 100 independent policies at varied lengths or eligible delivery rates. |
| Correctness | Cross-host application | [Six handoffs](../handoff.jsonl) on one host used simulated sync. Missing 320 separate-host sequences and 1,000 authorized propagation changes. |
| Correctness | Mutation and conflict | No per-operation interruption matrix at 100 trials per commit boundary or exactly-once reconciliation proof. |
| Privacy | Destination and credential | P2 bindings have local evidence. The managed route remains disabled pending owner decision. Installed client identity and runtime egress remain open. |
| Privacy | Tenant and role | PILOT documents six reads under one hosted principal. Two organizations, two vaults each, all roles and transition races remain open. |
| Privacy | Model sharing | [Simulated denial](../managed.json) covers the adapter. No complete allowed and denied matrix across web, CLI, MCP and workers. |
| Privacy | Retention and revocation | [Disconnected client](../runtime.json) retained its prior approval before update. No distributed withdrawal proof. This observation alone cannot establish misuse of a revoked mandatory rule. |
| Privacy | Audit and minimization | P2 documents local administrator controls. Missing end-to-end telemetry inspection under real roles. |
| Recovery | Read-only integrity | [SQLite sidecar regression](../README.md) was fixed locally. No release-wide optional-read effect audit. |
| Recovery | Offline and timeout | [Withholding tests](../runtime.json) do not establish distributed recovery after missed events or transport timeouts. |
| Recovery | Crash and fencing | Missing duplicate-worker, reordered event and stale-base drills on the service. |
| Recovery | Mixed versions | No witnessed rollback with active clients and continued reconciliation. |
| Recovery | Restore and uptime | Missing 30 consecutive service days, two restores and an emergency revocation drill. |
| Onboarding | Install and upgrade | [Installer tests](../history/replay.json) cover a historical package. No unified candidate matrix on clean and existing installations. |
| Onboarding | Client activation | Four successful prompted reads. Missing 100 opted-in and 100 negative controls per installed client, with timely delivery and duplicate accounting. |
| Onboarding | Route diagnostics | No end-to-end proof that disabled, offline and denied routes identify the correct remediation in every client. |
| Onboarding | CLI/MCP parity | No matched policy and effect matrix across both transports on the combined release. |
| Onboarding | Uninstall and administration | Historical uninstall controls and local P2 exercises do not prove revocation, removal and lifecycle across installed clients. |
| Usability | Concision and completeness | Correct fragments on two tickets. Missing complete-policy delivery and oversized withholding rates under realistic context limits. |
| Usability | Resources | [One thousand sequential known-key reads](../runtime.json) at 100k rows reached 0.67 ms p95. No 1M-note, 100-agent, noisy-neighbor or 24-hour soak evidence. |
| Usability | Graph | [18 positive and 59 negative JS file/export pairs](../graph.md) tied the import control. Missing 200 edges and 100 nonedges per language across at least three repositories. |
| Usability | Task outcomes | [Two tickets](../history/README.md) yielded 4/4 for MCP and 4/4 for identical rules in prompts, 2/4 without guidance. Missing the maintained-file comparison and powered analysis across 36 tickets, six repositories and 1,008 planned calls. |
| Usability | Costs and recovery | [Usage records](../history/trials.jsonl) show 108,383 input tokens including cache for MCP versus 39,587 for direct prompts. Missing fully loaded costs and operator recovery measurements. |

## Highest-value next test

Freeze a combined build with owner-approved routes. Change one exception and revoke a second rule between two physical hosts. Compare an equally informed maintained file against Knowz with identical task facts and independent grading. Record the time to update each source, stale applications, explicit denials, interrupted sync reconciliation and total context. This is a useful early rejection test before funding the full protocol.

The prospective advantage is distributing changes safely. No current evidence shows lower cost for a stable known rule. Require the prescribed paired confidence bound above −5 percentage points on complete acceptance, then either 15% lower cost per accepted ticket or 20% less owner maintenance with uncertainty excluding no improvement and no safety regression. The independent acceptance tests and second reviewer remain necessary even after a successful pilot.
