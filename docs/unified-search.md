# Unified search for coding agents

Use unified search for repeated discovery in a single ordinary vault. Start with a vault whose text may be stored locally and whose search terms may be sent to the profile's service. Use a live check for current instructions, permissions or policy. Use reviewed or checked project guidance for approved decisions.

## Research without project setup

For authorized general research, start with a short topic such as `Knowz App Framework`. Use `knowz search "Knowz App Framework" --research --explain --json` with CLI 0.5.24+ for discovery on the active tenant. In an unbound directory on 0.5.23 use `knowz search "Knowz App Framework" --explain --json`. A profile default can narrow that older search. Follow up with `--vault ID` from a promising hit.

Respect project routes, consent and offline or private settings. Reserve `--configured` for strictly required hybrid scope. Missing setup does not indicate disconnection. Search never authorizes a save.

See the [routing table and verification results](research-defaults.md).

## Hybrid search in one checkout

Use Knowz CLI 0.5.23+ with Knowz skills 0.21.0+. From your project, run the wizard, select an ordinary vault and choose whether queries may go online. Accept automatic lookups only if Claude Code or Codex should use short project terms for discovery.

```sh
knowz hybrid
knowz search "retryBudget" --explain
knowz hybrid status
```

This sets up one checkout without a routing file, new hooks or a resident process. By default the first download starts in the background. Local results can lag changes by up to five minutes. Titles, tags and text are stored in private plaintext SQLite. Cloud fallback sends missed queries online. `--fallback none` keeps queries local while still syncing data. `--cache-only` makes one search with no network activity. `--cloud` explicitly requests a current live result.

| Task | Command |
| --- | --- |
| Preview by name or UUID | `knowz hybrid enable --vault Engineering --dry-run` |
| Prewarm and approve automatic discovery | `knowz hybrid enable --vault Engineering --agents --wait` |
| Keep query terms local and refresh on use after 45 seconds | `knowz hybrid enable --vault Engineering --fallback none --refresh-seconds 45` |
| Require the configured scope in scripts | `knowz search "retryBudget" --configured --explain --json` |
| Diagnose or retry | `knowz hybrid status --json` or `knowz hybrid refresh` |
| Revoke skill consent | `knowz hybrid enable --vault Engineering --no-agents` |
| Disable and delete the shared snapshot | `knowz hybrid disable --clear` |

Agent participation depends on the host invoking the skill. A permission or identity mismatch blocks configured access. Disabling restores ordinary cloud search. Credentials and project settings stay outside the repository. Existing explicit coding routes still apply, including the older parallel `hybrid` helper for combining live search with your editable offline store.

## One-off search with CLI 0.5.22 or later

```sh
knowz search "retryBudget" --profile "$PROFILE" --vault "$VAULT_ID" --unified --explain --json
knowz sync cache --profile "$PROFILE" --vault "$VAULT_ID" --json
knowz search "retryBudget" --profile "$PROFILE" --vault "$VAULT_ID" --cache-only --explain --json
```

The CLI reports the route and refresh state on stderr and writes the result array to stdout. The first search uses the cloud. A detached worker checks the vault's protection and downloads its ordinary knowledge into an owner-only plaintext SQLite snapshot. Nothing needs to run at login. The worker does no work between queries once the download completes.

A warm search requires every term in the local full-text index and checks identifiers and quoted text. A miss, unreadable index or expired snapshot goes online to the same vault in unified mode. A `--cache-only` search never goes online. Missing or expired snapshots fail explicitly. The usual `--local` store remains separate, including drafts, locally generated chunks, embeddings and repository graphs.

| Trigger | Behavior |
| --- | --- |
| Local hit under 60 seconds | Serve immediately without HTTP |
| Local hit from 60 seconds to under five minutes | Serve the existing result and request a refresh in the background |
| Five minutes or older | Stop serving the snapshot |
| Confirmed denial or protected vault | Withhold results and invalidate the current snapshot |
| Interrupted pull | Keep the last complete snapshot subject to the same expiry |
| Multiple sessions on one machine | Share a snapshot and coordinate refreshes for the same endpoint, profile, tenant, credential and vault |

**Data lifetime matters.** Edits, removals and revocations can lag until the next refresh or expiry. Expiry stops reads. It leaves the files on disk. Run `knowz sync cache --clear --profile "$PROFILE" --vault "$VAULT_ID"` before changing credentials to remove that snapshot. Use `--refresh` in place of `--clear` to wait for one refresh. Neither operation pushes local edits. Encrypted vaults and CMEK profiles use the existing explicit pull and offline workflow.

## Optional manual route for a specific topic

In a trusted project's `knowz-vaults.md`, keep the selected vault's ID and rules. Use the actual named profile for the connection. Enable this only with permission for local plaintext storage and online fallback.

```markdown
- **Connection**: cli:<profile>
- **Coding lookup**: unified
- **When to query**:
  - When implementing retry policy for the parcel worker
```

Claude Code and Codex can invoke the same installed helper while inspecting code. It sends a short scoped query to the CLI, enforces a three-second budget and returns up to four excerpts. It never retries through another profile. A timeout or incomplete result leaves the question open. Verify any returned guidance against the repository. Set the mode to `off` to stop future automatic lookups. Clear stored data separately.

## Reproduce the checks

The CLI source contains `cli/scripts/unified-search-smoke.mjs` and `cli/scripts/unified-search-scale.mjs`. Build first. The process test holds a server response open until four foreground clients have exited. It checks a single background download, two subsequent reads with zero HTTP calls, and invalidation after an access denial. The scale script measures the SQLite portion alone with synthetic data, one edit and one withdrawal. It excludes network time and process startup.

For a hosted test, follow the [Decision Lab instructions](../scripts/decision-lab/README.md#unified-search-verification). The script checks IDs on every query, alternates measured modes, times fresh CLI processes and clears only its own lab snapshot. It uses known topic names. It cannot measure how well the agent answers novel questions or repairs code.

### Release verification on 21 December 2026

On one Apple Silicon Mac with the [published CLI 0.5.22](https://github.com/knowz-io/knowz-cli/releases/tag/v0.5.22), the Decision Lab ran 15 pairs of queries against three known topics in one hosted test vault. Each call started a new CLI process. The first result matched the expected item and vault for the cold query and all 30 paired lookups. The separate miss went to the cloud.

| Route | Calls | Observed time |
| --- | ---: | ---: |
| Cold unified | 1 | 547 ms |
| Warm unified | 15 | 239 ms median |
| Direct cloud | 15 | 361 ms median |
| Unified miss | 1 | 413 ms |

Warm lookups were faster in all 15 pairs, with a 34% lower median. An unchanged refresh downloaded zero additional bodies. [Raw timings](decision-lab/unified-0.5.22.json) are in milliseconds. The repeated queries are correlated and the sample is small. Treat this as a check of routing and local latency on that machine.

In a separate hosted lifecycle run using the release candidate, a temporary note changed and then was withdrawn. The first eligible lookup served its existing version while a refresh downloaded one revised body. The next refresh removed the withdrawn note without downloading any other bodies.

In three local synthetic runs with 10,000 records the median SQLite build took 422 ms. A refresh with one changed and one withdrawn item took 208 ms. The initial per-item implementation took 13.9 s and 15.0 s in one baseline run. These measurements isolate index work from network latency.

## Project onboarding results with the released CLI 0.5.23

On 21 December 2026 we ran the [project verification protocol](../scripts/decision-lab/README.md#project-hybrid-verification) on macOS arm64 against a hosted QA tenant. Each call launched a new CLI process. We alternated direct cloud search from an unconfigured directory and plain search from the configured project, using the same profile, ordinary vault, limit and topic. The test asserted the vault and top item ID on every query.

| Measurement | Observed |
| --- | ---: |
| Setup returned after queuing the download | 502 ms |
| First observed ready status from setup start | 1,887 ms |
| Direct cloud search median, 15 calls | 491 ms |
| Warm plain search median, 15 calls | 232 ms |
| CLI agent search median, 3 calls | 220 ms |

The warm path was faster in 15 of 15 pairs. All 33 CLI lookups and six helper lookups returned the expected first item. The agent helpers for Claude Code and Codex each ran against all three topics. We confirmed a cloud miss route, a private miss route, zero unchanged bodies fetched on refresh and successful removal. [Raw measurements](decision-lab/hybrid-0.5.23.json) include all paired timings.

These are repeated known-topic lookups in a small synthetic vault on one machine. The results measure CLI routing and warm latency. They do not establish model accuracy, agent productivity, enterprise-scale speed or cross-machine consistency.
