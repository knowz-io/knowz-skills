# Background memory review for coding harnesses

The coding session should never wait for memory capture, vault authentication, embedding or synchronization. A developer can use one-shot scans, run a local watcher independently, or give an existing session-start hook permission to wake that watcher. These choices are independent of coding lookup.

## Implemented in the plugin prototype

```mermaid
flowchart LR
  A[Agent or editor] -->|ordinary file save| B[Project memory folder]
  B -->|file event or periodic scan| C[Detached local watcher]
  D[Optional session start] -. resume if enabled .-> C
  C -->|filenames and digests| E[(Private SQLite ledger)]
  E -->|on request| F[Review selected revisions]
  B -->|read selected body again| F
  F -->|approved proposal| G[Normal Knowz save or amend]
  G -->|verified result| H[Acknowledge revision]
  H --> E
```

The [watcher](../skills/knowz-auto/scripts/memory.mjs) owns detection only. It neither changes memory files nor writes to the CLI's knowledge store. This matters because an ordinary CLI ingest creates pushable items. A user running a later sync should never publish a local memory just because a watcher noticed it.

### Trigger and resource costs

| Trigger | Work paid by the agent | Work in another process |
|---|---|---|
| Normal tool call or token generation | None from the watcher | None until a file changes |
| Save or atomic rename | Ordinary file write | Check changed notes after 80 ms of quiet or a 400 ms burst. Recheck all notes for index changes |
| Optional session start | Launch Node and detach a wake-up request | Check enrollment and owner, restart if needed |
| No filesystem events | None | Check stop flag every 2 seconds and reconcile every 60 seconds |
| Explicit review | List or open selected revisions | No automated cloud work |

The watcher detaches with closed standard streams and a minimal environment. No prompt or tool result is required. It checks ownership using a per-folder token, process liveness and a time-limited lease. The first baseline includes existing eligible notes without proposing historical uploads. After downtime, a scan compares the current files with the acknowledged baseline. If the host reaps detached children, use manual scans or a user-managed process launcher.

The optional wake-up command is `node "<absolute-helper>" hook --dir "<absolute-folder>"`. Use an asynchronous session-start action where supported. The command returns without waiting for SQLite, the folder scan or the worker. A synchronous host still pays Node startup once. There is no per-write shell or per-tool hook, and no automatic edit to harness settings. The existing CLI tool-observation and session-sealing hooks are separate features and remain unchanged.

### What counts as a change

- One explicit directory, direct non-hidden `.md` files only. Skip links, non-regular files and notes larger than 128 KiB. Refuse scans over 512 Markdown files. A disappeared directory is a scan failure.
- Plain Markdown is eligible. For simple frontmatter accept a single `type: project` or `type: reference` line, including under `metadata`. Other typed notes, including user and feedback, are excluded. This is a format filter, not secret detection. Only choose a trusted project-specific folder.
- `MEMORY.md` supplies link titles. It is never offered as a whole note. Compare the effective title and trimmed body after removing frontmatter and normalizing CRLF. A metadata timestamp alone produces no review. Other index prose and nested paths are outside this prototype.
- Diff the current and acknowledged snapshots. Ten edits create one candidate. Reverting to the baseline removes it. Match a rename only when one removed body and one added body share a unique digest. A simultaneous move and rewrite can appear as separate changes. Removal means confirmed absence. A previously tracked file that is oversized, unreadable, excluded, unstable or unsafe is held for inspection and cannot be acknowledged as a deletion.
- The ledger contains filenames, digests, timestamps and worker state. It contains no note text, credentials, vault routing or remote IDs. Stopping retains the ledger. Losing it resets the baseline, so the next scan cannot recover changes made before that baseline.

### Review and publication

The [review instructions](../skills/knowz-auto/references/memory.md) use `list` for metadata, `show` for one current revision, and `ack` after a verified write or explicit dismissal. Opening a note puts its body into the assistant's context. A revision binds the source folder, old and new paths, and before/after digests. Both `show` and `ack` rescan and reject stale revisions. A change during a remote write remains pending. No removal authorizes a remote delete.

The local queue contains suggestions, not approved mutations. Keep it separate from `knowz-pending.md`, which may contain an approved write with an uncertain outcome. When delivery is uncertain, verify the original operation before retrying. The watcher has no remote identity map and cannot infer that an arbitrary renamed note should replace a particular vault item.

## Measurements on this Mac

In a temporary folder with 200 synthetic project notes, five hook launches while SQLite was exclusively locked had median wall times of 30 ms with Node 22.23.2 and 72 ms with Node 26.13.1. Sixty writes to a single note produced one pending change visible in 483 and 529 ms respectively, including polling. These measurements cover local processes, not a full harness session or remote writes.

Run `node --test scripts/knowz-memory.test.mjs` to exercise the watcher and lock behavior with temporary homes. The tests use no account, installed hooks or network.

## Next design step in the Knowz CLI

Move the watcher into a shared CLI worker once the behavior is stable. One worker per OS user can multiplex enrolled folders across sessions. Keep each folder bound to an explicitly approved profile, endpoint, tenant, vault and project. Revalidate that binding when credentials change. Authenticate local IPC using OS permissions. Coalesce wake-ups, cap concurrent jobs and shut down idle workers.

1. **Fast reads.** Keep a read-only SQLite search connection warm. Give optional coding lookups a 50 ms local target. Search the user's approved local data only. If the harness can accept a later result, issue an authorized live query concurrently, deduplicate by vault and item ID and surface fresh hits at the next natural step. Otherwise skip late results. Explicit searches may wait for complete coverage. The helper can already stream local hits before the final response. Single-response calls wait for both sources up to the 1.5 second budget.
2. **Background refresh.** Pull only authorized vault deltas on a bounded schedule with backoff. Handle deletions, revoked access, profile changes and encrypted vaults before enabling unattended replication. Track last successful refresh per vault. Never push a local edit from a pull job.
3. **Optional publishing.** Require separate consent for a specific destination and the exact revision or a narrowly defined future policy. Persist approved jobs in a transactional outbox with revision, destination, remote ID and expected version. Send through the CLI away from the agent thread. Recheck content and permissions at dispatch. Use server-side idempotency and conditional updates where available. Otherwise stop on uncertain delivery or conflicts and require reconciliation. No automatic deletes.
4. **Acceptance.** Compare representative coding sessions with the watcher disabled and enabled. Measure tool latency, process count, idle CPU, wake-up cost, time to useful retrieval, stale hits and duplicate writes. Include lost events, abrupt worker death, two simultaneous sessions, offline startup and account changes.
