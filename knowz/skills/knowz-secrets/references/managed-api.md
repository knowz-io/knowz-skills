# Integrating managed Secrets

This guide is for the owner of a trusted host. The agent may invoke only an already authorized
operation. Keep the account, authenticated client, configuration, source, consumer and process
outside the agent's shell, filesystem and logs. Authorize one caller and operation at a time.
Keep credentials and delivery files out of project folders and watched memory directories.

## Existing CLI tools

A compatible Knowz CLI supports `--agent-stdio` on `secret create` with `--generate token`
or `--generate ed25519`, and on `secret use` with a full reference and `--out` pointing to a
new file in a private directory. The operator fixes `--managed --profile PROFILE` and a neutral
label for creation or an approved app destination and short TTL for delivery. Check installed
help. The five-minute, one-use tools take no arguments. Keep the process alive until cleanup.
The operator must prevent automatic restarts or retries. This interface cannot import a value
or rotate a record.

## Optional in-process API adapter

Use [managed.mjs](../scripts/managed.mjs) inside a reviewed, isolated Node 22+ host with
compatible `@knowzai/api-client` and `@knowzai/crypto` packages (tested with 0.5.23).
The adapter registers nothing by itself. The host supplies the approved platform HTTPS origin,
fixed authentication callback, expected lowercase tenant and user UUIDs and operation. Use a
full authorized user session or personal API key inside the host. Service keys, agent grants
and scoped knowledge access cannot authorize this API. Never give the agent the host credential.

```js
import { createApiClient } from '@knowzai/api-client';
import * as crypto from '@knowzai/crypto';
import { createManagedTool } from './scripts/managed.mjs';

// All variables below come from the owner's trusted configuration.
const client = createApiClient({ baseUrl, dialect: 'platform', auth, retries: 0 });
const tool = createManagedTool({
  client, crypto, tenantId, userId,
  action: 'deliver', reference, revision, consume: approvedApp,
});
```

Expose only `tool.name`, `tool.inputSchema` and a handler calling `await tool.run(args)`
with the original JSON arguments. Return only its receipt. Construct the tool once per approval,
outside the request handler. Each instance accepts one empty object within five minutes of
creation. It consumes the authorization before I/O. On failure, return a generic status and
reconcile privately. Never forward raw exceptions or HTTP bodies.

| Action | Fixed host inputs in addition to the client, crypto and identity | Receipt |
|---|---|---|
| `create` | Neutral `label`, private `source`, optional future `expiresAt` in Unix seconds | `{ reference, revision }` |
| `rotate` | Full `reference`, expected `revision`, private `source`. Preserves label and expiry | `{ reference, revision }` |
| `deliver` | Full `reference`, expected `revision`, trusted `consume` callback | `{ delivered: true }` |

Use a dedicated mutable `Uint8Array` of 1–16384 bytes from `await source()`. The adapter clears
the supplied buffer. `await consume(bytes)` must finish using the bytes before returning and
throw on failure. Its return value is discarded. The adapter clears the delivered buffer on
success and failure. Copies made elsewhere can persist.

## Managed API contract

The official client uses `/api/v1/secrets/managed` with no-store requests. Keep redirects and
automatic retries disabled. Never use ordinary Knowledge endpoints or send raw secret JSON.

1. `listManaged()` uses GET at the root. Verify tenant and owner, write permission for mutations,
   and the exact live revision for use or rotation. The index includes labels. Keep it private.
2. For writes, `prepareManaged(id)` uses POST `/{id}/prepare` to obtain a short-lived upload
   ticket and public key. `sealManagedSecret` encrypts label and value separately.
   `putManaged(id, body)` uses PUT `/{id}` with revision 1 for a new UUID or the next revision
   for a rotation. Check both the returned ID and revision.
3. For reads, `openManagedSecret` supplies a fresh delivery public key to
   `useManaged(id, revision, publicKey)` via POST `/{id}/use`. The host opens the returned
   authenticated envelope in memory and passes the bytes directly to the approved consumer.

Knowz v2 transport envelopes use X25519, HKDF-SHA-256 and AES-256-GCM. They bind the tenant,
user, secret ID, revision, expiry and field or delivery purpose. Managed storage uses server-held
protection at rest. Knowz can decrypt for authorized, audited use. Choose an owner-held vault
when the owner must retain custody of the key.
