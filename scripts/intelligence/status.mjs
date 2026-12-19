// This is an evidence index, never a deployment or approval mechanism.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
const root = new URL('../../docs/intelligence/', import.meta.url);
const records = JSON.parse(readFileSync(new URL('sequence.json', root)));
assert.equal(records.length, 12);
for (const [i, [id, name, state, evidence, action]] of records.entries()) {
  assert.equal(id, 'A' + String(i + 1).padStart(2, '0'));
  assert.ok(statSync(new URL(evidence, root)).size > 0);
  console.log(id, state, name, '—', evidence);
  if (state !== 'verified-local') console.log('   ', action);
}
