# Decision Lab at scale

[Study and limitations](../../../docs/decision-lab/scale/README.md) · [Parent lab](../README.md)

## Offline audit

On macOS with Node 26 and sandbox-exec, run from the repository root. These commands use the archived results and require no account, Docker or agent usage.

```sh
node --test scripts/decision-lab/scale/scale.test.mjs
node scripts/decision-lab/scale/audit.mjs docs/decision-lab/scale
```

The audit regrades source against the original callers and boundary tests. It checks unique sessions, handoff direction, prompt consistency, expiry traces, observed scope markers, query matrices, sync revisions and summary totals. It cannot replay elapsed time or independently authenticate a historical model response.

## New experiment

Use a dedicated, authorized Decision Lab with the parent study complete at revision 2, including its original six repository notes. The lab directory must be absolute and private. Use a fresh experimental vault per study. Do not point these scripts at an everyday tenant. The init and sync stages write three synthetic records and change them once via CLI 0.5.17. No distractors are uploaded. Docker runs the Linux reader without network access or credentials. Only its package installation needs network access. Model calls are metered.

```sh
umask 077
export DECISION_LAB="$lab"
w=scripts/decision-lab/scale
d="$lab/scale"
mkdir -p "$d/linux"
docker run --rm -v "$d/linux:/app" -w /app node:22-slim npm install --no-audit --no-fund @knowzai/cli@0.5.17
node "$w/store.mjs" init
node "$w/sync.mjs"
node "$w/queries.mjs"
node "$w/unscoped.mjs"
node "$w/fast.mjs"
node "$w/refine.mjs"
node "$w/load.mjs"
node "$w/run.mjs"
node "$w/audit.mjs" "$d" "$d/verified"
node "$w/audit.mjs" "$d/verified"
```

The snapshot must be closed before transfer. The registry and one-hour manifest stay private. Never push the dense database. After a partial run inspect the stored state before retrying a hosted write. The agent runner skips saved sessions. It refuses to overwrite an orphaned call log. The optional final argument to run.mjs filters session keys with a regular expression. In the archived iteration the two shipping tool conditions ran first, then the remaining original five conditions, then fast, expired and explicit separately. A fresh combined run can differ in order and timing.

The MCP server is a synthetic test adapter. Giving it a project key and known ID is an intentional control. The fast reader relies on local SQLite schema 8 and a pre-reviewed digest. The stale CLI experiment trusts fixture ownership and an explicit revision label. The expired arms inject an expired timestamp into a private in-memory copy. None of these mechanisms constitutes a production permission service.

## Smoke-test the product paths

On the completed private lab, `DECISION_LAB="$lab" node scripts/decision-lab/scale/verify-product.mjs --live-lab` runs both plugin helpers with project and approval terms over all 18 previously unscoped queries. It compares preview contents against the synthetic rules before approving them in a temporary HOME, tests a stale snapshot and live recovery, and pulls the synthetic vault into the temporary copy. It uses the existing isolated CLI identity and makes no hosted writes. The fixture is removed on exit. The smoke test calls the helper commands directly and does not start a model session.
