# A06 · Local memory change detection

A tracked note growing to 132,000 bytes previously appeared as a removal. Reproduced on the 0.18.1 source with a synthetic home, a single Markdown note and two scans. The old result reported one pending removal and no failed scan. Four new regression cases failed before the fix. The migration control already passed.

## Current behavior

A hold preserves the last acknowledged digest. The watcher keeps held entries out of additions, edits, removals and rename matching. An observed change of state invalidates the old review token even if the same contents reappear later. Identical repeated scans keep the token stable. Unseen ineligible notes never enter the ledger.

| Observation | What a reviewer sees |
|---|---|
| 132,000-byte tracked note | `oversized` in scan issues, one held note and no removal |
| No read permission or invalid UTF-8 | `unreadable` |
| Symbolic link, hard link or non-regular entry | `unsafe` |
| Private type, malformed metadata or empty body | `excluded` or `empty` |
| Changed during the read or vanished after enumeration | `unstable` or `missing` until a new observation |
| Absent on a worker pass | Worker holds the path pending a second observation and schedules a recheck after 500 ms. A manual full scan confirms absence immediately |
| Unusable title index | Scan fails and leaves the previous queue intact. Repeat the scan after restoring the index |
| Previously held note restored | Compare with the acknowledged baseline. Review any new pending revision separately |

Only an explicit `show` selects a body for return. Each scan reads at most the initial bounded size of a file and retains hashes for the rest of the sweep. The watcher revalidates its ownership token inside the scan transaction. It never syncs, shares or publishes. See the [operator guide](../../knowz/skills/knowz-auto/references/memory.md) for local commands, enrollment and review safeguards.

## Verification

Run `node --test scripts/knowz-memory.test.mjs` from the repository root. The suite uses isolated temporary homes and actual detached workers. All 11 tests passed on Node 22.23.2 and Node 26.13.1 on Apple silicon. They cover plugin parity, stale acknowledgment, revision recovery, older SQLite ledger migration, excluded files, unsafe links, missing index coverage, concurrent editing, a locked ledger, detached startup and stopping.

A separate Node 26.13.1 stress check used 512 direct Markdown files of 128 KiB each (64 MiB total) in a fresh temporary home. Three fresh Node processes scanned the same directory and ledger. Wall time including launch was 149, 153 and 156 ms. Peak RSS from process.resourceUsage was 67,488, 66,640 and 65,088 KiB respectively. The 513th file caused a failed scan. Removing it and starting the detached worker restored healthy status. Four samples two seconds apart showed 64,144 KiB RSS and 0.16 seconds cumulative CPU time. Stop returned the worker to disabled and not running.

These measurements describe one brief local run. The sample excludes the 60-second periodic repair pass and does not establish a sustained CPU target. OS file notifications can coalesce edits. A change that begins and ends between observations may go undetected. The Markdown filter cannot identify every secret. Only use a trusted, project-specific directory. No real profile, account, installed hook or hosted service was changed.
