# Unified search for coding agents

Use unified search for repeated discovery in a single ordinary vault. Start with a vault whose text may be stored locally and whose search terms may be sent to the profile's service. Use a live check for current instructions, permissions or policy. Use reviewed or checked project guidance for approved decisions.

## Try it with CLI 0.5.22 or later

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

## Enable for a project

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
