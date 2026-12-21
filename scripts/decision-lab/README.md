# Decision Lab

Run from the repository root on macOS with Node 26, sandbox-exec, Git, Knowz CLI 0.5.17, Claude Code and Codex CLI. These are **metered** agent runs. The setup below uses fresh temporary projects, synthetic records and an isolated Knowz profile. Each coding CLI uses its existing model authentication. No personal vault is read. Inspect the scripts before running.

## Replay without accounts

```sh
node --test scripts/decision-lab/lab.test.mjs
node scripts/decision-lab/replay.mjs docs/decision-lab/runs.json
node scripts/decision-lab/check-handoff.mjs docs/decision-lab/handoff.json
```

The grader runs the submitted source in a temporary directory using macOS sandbox-exec and Node permissions, without network, file writes, subprocesses or access to home files. It runs the original caller and fresh test inputs. Replaying a response does not contact an agent or the vault.

## New controls

```sh
umask 077
mkdir -p "$HOME/.local/state/knowz-harness"
lab=$(mktemp -d "$HOME/.local/state/knowz-harness/trial-XXXXXX")
w=scripts/decision-lab
node "$w/batch.mjs" "$lab/runs" repo 1
node "$w/batch.mjs" "$lab/runs" repo,memory,guide,archive 1,2
node "$w/graph.mjs" "$lab" 1
node "$w/graph.mjs" "$lab" 2
node "$w/offline.mjs" "$lab"
node "$w/batch.mjs" "$lab/runs" sqlite,sqlitegraph 1,2
for mode in old fresh sqlite; do node "$w/handoff.mjs" "$lab" "$mode"; done
node "$w/replay.mjs" "$lab/runs" "$lab/verified"
node "$w/check-handoff.mjs" "$lab/handoff" "$lab/verified"
```

The first command captures the agent's own note. Subsequent rounds reuse those six results, with one file per condition. Existing runs are skipped, including failures. Preserve failures and use a separate root for a new run. SQLite fixtures use separate local stores per revision and a second synthetic vault as a scope check. This does not simulate a server sync. The graph uses incremental indexing of the same checkout across revisions. Only verified incoming calls from the unchanged client source are supplied.

## Hosted tenant extension

Use a new, authorized email. Registration requires the account holder's age confirmation. The helper creates a unique password and uses the macOS login Keychain for recovery. The registration, identity checks, vault creation, knowledge creation, updates, searches, reads and pulls all go through the Knowz CLI. The profile is dedicated to this experiment. No shared team data or account credentials belong in the trial output.

```sh
python3 "$w/register.py" "$lab"
node "$w/hosted.mjs" "$lab" --run-hosted
```

This adds 24 hosted coding attempts and six handoffs. The first command calls `knowz login --register` over stdin and compares the verified tenant and email. Never register twice to recover from a partial success. Inspect the dedicated profile first. The second command checks the tenant, creates one vault, publishes three synthetic records, checks retrieval and runs revision 1. It updates the same IDs to revision 2, verifies content after the change and repeats. It never modifies a record whose previous text differs from the expected fixture. No sync push or client hooks are needed.

For subsequent manual inspection use the same shell variables and dedicated profile. Do not post identity or vault identifiers in public reports.

```sh
lab_knowz() {
  env -i HOME="$lab/hosted" USER="$USER" PATH="$PATH" KNOWZ_CONFIG_DIR="$lab/hosted/.knowz" knowz "$@" --profile "$(node -p "require(process.argv[1]).profile" "$lab/tenant.json")" --api-url https://api.knowz.io
}
lab_knowz whoami
lab_knowz vault list
DECISION_LAB="$lab" node "$w/tenant.mjs" check
```

The live path records search rank, validates the selected ID and vault, and reads the full body before model delivery. Search results outside the intended scope are rejected. The graph comes from local CLI indexing, separate from hosted knowledge. No direct SQL or REST administration is used. A preflight failure stops that stage. Once a trial starts, failed delivery remains in the denominator. A successful retrieval does not certify an owner or grant permission. This small experiment uses known fixture digests as an explicit allowlist.

## Verify completeness

After the hosted pass, run `node scripts/decision-lab/audit.mjs "$lab/verified" --write` to generate a summary of the full matrix. To check the archived results, run `node scripts/decision-lab/audit.mjs docs/decision-lab`. This checks unique combinations, direction of handoffs, expected digests and observed timings. Use the two replay commands above to regrade the source. The identity preflight may retry a temporary network failure twice. Each scored lookup runs once. A resumed batch skips saved records and waits for ongoing workers to finish before reporting a failure.

## Unified search verification

With the isolated Decision Lab profile already published, CLI 0.5.22+ on PATH, and no existing unified snapshot for the lab vault, run `node scripts/decision-lab/unified.mjs`. This checks one cold fallback, a detached download, an incremental refresh and 15 alternating pairs of fresh CLI processes for the three known topic names. It also checks the route on a miss and clears the lab snapshot. The timing includes process startup. This measures repeated topic lookup on a small vault. It cannot establish semantic accuracy, coding productivity or a service latency guarantee.

### Project hybrid verification

With the synthetic hosted lab prepared as above and CLI 0.5.23+ on PATH, run `node scripts/decision-lab/hybrid.mjs`. Begin with no preference or snapshot in this lab. It verifies tenant identity and separate working directories before enabling project search. The lab parent stays unconfigured for the direct cloud control. Both routes use the same credential, vault and query limit. The script alternates which route runs first for 15 pairs across three known topics, checks the first record and vault every time, and measures whole processes in milliseconds. It invokes each bundled coding helper once per topic, checks online and private misses and clears its test preference and snapshot on exit. No model, remote writes or user checkout changes are involved. Use the numbers to assess routing and latency only.
