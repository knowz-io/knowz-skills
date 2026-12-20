// Local composition test with a trusted Workstream B checkout supplied explicitly.
// This exercises real resolution code with synthetic callbacks, never a live account.
import { policy, pin, studyRegistry } from '../fixtures/knowz-policy.mjs';
import { openDelivery } from '../../knowz/skills/knowz-auto/scripts/delivery.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const base = resolve(process.argv[2], 'knowz/skills/knowz-auto/scripts');
const file = resolve(base, 'decision.mjs');
const { encodeDecision, resolveDecisions } = await import(pathToFileURL(file));
const scope = {
  tenant: 'sample',
  project: 'release',
  vault: 'vault',
  endpoint: 'https://example.invalid',
  subject: 'user',
};
const registry = studyRegistry(scope);
const decision = {
  schema: 'knowz.decision.v1',
  tenant: scope.tenant,
  project: scope.project,
  vault: scope.vault,
  id: 'delivery',
  revision: 2,
  owner: 'owner',
  source: 'synthetic',
  authority: 'mandatory',
  sensitivity: 'synthetic',
  state: 'approved',
  starts: Date.now() - 5000,
  expires: Date.now() + 60000,
  supersedes: 1,
  uses: ['agent-context'],
  rule: 'No routine releases on Friday.',
  exceptions: ['Allow hotfixes with incident approval.'],
  checks: ['Friday hotfix requires approval.'],
};
const row = {
  id: decision.id,
  owner: decision.owner,
  version: 2,
  vaultId: scope.vault,
  content: encodeDecision(decision).content,
};
const control = { id: 'policy', version: 1, vaultId: scope.vault, content: policy(scope, row) };
const selected = { ...pin(scope, control), decisionId: row.id, revision: 2, owner: row.owner };
const identity = { ...scope, active: true };
let reads = 0;
const host = {
  scope,
  loadSelection: () => [selected],
  loadRegistry: () => registry,
  identity: () => identity,
  readLive(id) {
    reads++;
    return id === row.id ? row : control;
  },
};
const client = openDelivery({
  mode: 'managed',
  resolve: ({ budget, deadlineMs }) => resolveDecisions({ ...host, budget, deadlineMs }),
});
const request = () => client.request({ task: 'check' });
const ok = await request();
assert.equal(ok.status, 'ok');
assert.deepEqual(JSON.parse(ok.payload), [{ rule: decision.rule, exceptions: decision.exceptions }]);
assert.equal((await request()).status, 'duplicate');
assert.equal(reads, 4);
async function refusal() {
  const r = await request();
  assert.equal(r.status, 'withheld');
  assert.equal(r.payload, undefined);
}
identity.active = false;
await refusal();
identity.active = true;
registry[1].actions['share-with-model'] = 'review';
await refusal();
registry[1].actions['share-with-model'] = 'allow';
identity.tenant = 'other';
await refusal();
identity.tenant = scope.tenant;
row.content += ' ';
await refusal();
client.close();
const sha = (name) =>
  createHash('sha256')
    .update(readFileSync(resolve(base, name + '.mjs')))
    .digest('hex');
console.log(
  JSON.stringify(
    {
      adapter: sha('decision'),
      rules: sha('rules'),
      verified: [
        'whole',
        'duplicate after recheck',
        'inactive',
        'transfer not granted',
        'changed tenant',
        'changed content',
      ],
      live: false,
    },
    null,
    2,
  ),
);
