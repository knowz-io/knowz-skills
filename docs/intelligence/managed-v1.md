# Managed decisions and change tracking

The [managed adapter](../../knowz/skills/knowz-auto/scripts/managed.mjs) connects a trusted host to Workstream B's enterprise v1 candidate. It reads approved rules by known source ID and tracks changes to one known source per pull. It is opt-in. The default plugin and CLI profiles, installed hooks and local reviewed reader are unchanged.

## Host setup

Use a separate trusted worker per origin, tenant, repository, vault, client and binding. Resolve the assigned scope, approved destination and mandatory source IDs with their owners outside the prompt. Keep credentials and evidence inside that worker. A model may receive only the delivery payload, as untrusted data. The host is responsible for enforcing the approved model destination, clearing restricted context, stopping pending transmissions and quarantining unsent drafts. Never accept these settings from an untrusted checkout.

The operator must enable repository access, decisions, the decision epoch, approval policy and the decision feed on the candidate server. For enrolled tenants, use distinct authorized workers for model delivery and metadata synchronization. Each worker receives only its own credentials and state. A role does not inherit rights from the other role.

```js
import { openManaged } from './knowz/skills/knowz-auto/scripts/managed.mjs';
import { openDelivery } from './knowz/skills/knowz-auto/scripts/delivery.mjs';

// Inside the model delivery worker
const reader = openManaged({
  ...decisionBinding,
  credential: getRawAgentToken,
  invalidate: quarantineScope,
});
const delivery = openDelivery({
  mode: 'managed',
  resolve: reader.resolver([{ id: approvedSourceId, owner: expectedOwnerId }]),
});
try {
  const packet = await delivery.request({ task: trustedTaskId, signal });
  if (packet.status === 'ok') deliverToApprovedDestination(packet.payload);
} finally {
  delivery.close();
  reader.close();
}
```

```js
// Inside the separately authorized metadata worker
const watcher = openManaged({
  ...syncBinding,
  credential: getRawSyncToken,
  directory: privateDirectory,
  invalidate: quarantineScope,
});
try {
  const change = await watcher.pull(approvedSourceId, { signal });
  if (change.status === 'ok') recordOperation(change.operation, change.revision);
} finally {
  watcher.close();
}
```

- Each binding supplies a canonical HTTPS origin without a trailing slash, plus `bindingId`, `client`, `tenantId`, `repositoryId` and `vaultId`. Use lowercase UUIDs and the assigned client slug. The credential callback returns the raw token per operation. Do not place tokens in configuration files, arguments or logs.
- `invalidate(reason)` must synchronously clear **all** derived representations for this scope and mark pending work as quarantined before returning. A throw or promise disables this instance. A fresh process must start without inherited protected context. If the worker is offline or lost, the host must independently stop using its context. There is no offline grant.
- Supply the sync worker an existing owner-only canonical directory on a trusted local POSIX filesystem outside the checkout. The [SQLite checkpoint](../../knowz/skills/knowz-auto/scripts/managed-checkpoint.mjs) uses a private file per scope, storing hashed item keys, revision, state hash, tombstone, deadlines, opaque cursor, epoch, last observed time and generation. There is no stored token or decision text. Do not expose or replicate this file. Protect local storage under enterprise retention and encryption policy.
- Keep workers alive where appropriate. Serialize operations per binding. Network calls are asynchronous and cancellable with a 1,500 ms maximum per operation. SQLite transactions and invalidation are synchronous, so run the worker outside the coding agent's input loop. No daemon, poller, retries or publication are installed. The optional injected fetch and clock are trusted test seams.

## Guarantees and limits

Each operation obtains capabilities, checks preview, calls only the authorized item route and checks capabilities again. Arbitrary origins, redirects, tenant overrides and sponsor fallback are unsupported. Live decisions require read and share grants. Validation covers canonical UTF-8 bytes, SHA-256, approval state, scope, owner, revision, ordered checks and exceptions, permitted use and active deadlines. The shorter of the wrapper and capability deadlines limits delivery even if the approved text lives longer. The v1 adapter requires one complete rule with its exceptions, up to 1,200 UTF-8 payload bytes. More than one source is withheld before any request. Separate reads cannot establish a shared revision snapshot. A grant recheck cannot prove that every earlier decision still exists. Do not combine individual reads into a mandatory bundle. An earlier decision or a metadata update cannot authorize a later delivery.

Metadata requires read and sync capability, including server-side retention policy. An upsert invalidates derived data and signals a refresh. A same-revision deletion wins until a higher approved revision arrives. An unchanged event can advance the private cursor. A transaction compares the input position, generation, state and epoch before committing. A delayed response cannot overwrite a newer checkpoint. On transaction failure the previously committed position remains available. Expired continuations are discarded. An approval expiring before its continuation immediately invalidates context on the next pull and still permits the server to return a deletion.

Denial, lost credentials, timeout, malformed responses, clock rollback and conflict withhold results and invalidate prior continuations. A subsequent explicit pull starts with an authorized snapshot. A grant epoch change also requires a new snapshot. Withheld responses contain only a reason and no automatic retry instruction. The adapter retains revision floors for synchronized items across restarts. Decision-only workers keep those checks in process and rely on current server authority after restart.

The API coalesces changes. It does not expose discovery, every intermediate edit, a multi-item transactional snapshot, or a global revocation broadcast. A revocation after the final live check cannot recall an already delivered message. No production rollout, multi-machine continuity or service-level guarantee follows from local tests.

## Verification

Run with Node 22.23.2 or Node 26.13.1 in the skills checkout. The optional second command reads only the sibling candidate's redacted HTTP capture. It uses that fixture's clock and opaque cursor placeholders.

```sh
node --test scripts/knowz-{managed,delivery}.test.mjs
B_WIRE=/absolute/path/to/contracts/enterprise/v1/producer.json \
  node --test scripts/knowz-{managed,delivery}.test.mjs
```

The tests exercise live authorization sequencing with injected transport, evidence checks, shorter grant deadlines, denial and quarantine, interrupted SQL commits, expired approvals, delayed workers, stale snapshots, tombstones, restart and scope isolation. Capture replay checks wire compatibility. It does not authenticate with a hosted service or prove network propagation.
