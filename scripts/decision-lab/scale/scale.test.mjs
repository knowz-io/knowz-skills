import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, symlinkSync, rmSync, readFileSync } from 'node:fs';
import { readApproved, digest } from './fast.mjs';
import { resolveProject, validate } from './search.mjs';
import { decision, noise } from './store.mjs';
import { cases } from '../cases.mjs';
import { audit, median } from './audit.mjs';

const c = cases[0];
const reg = { vault: 'scope', items: { parcel: 'one' }, revision: 2 };
const approved = {
  vault: reg.vault,
  entries: { parcel: { id: 'one', digest: digest(decision(c, 2)) } },
  revision: 2,
  expires: 100,
};
test('approval is bound to vault, exact item, revision, digest, sync state, and expiry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'approved-test-'));
  try {
    const dbPath = join(dir, 'sample.db');
    const db = new DatabaseSync(dbPath);
    db.exec(
      "CREATE TABLE meta(key,value);INSERT INTO meta VALUES ('schemaVersion','8');CREATE TABLE items(id,vault_id,content,sync_state)",
    );
    const put = (content, state = 'synced') => {
      db.exec('DELETE FROM items');
      db.prepare("INSERT INTO items VALUES ('one','scope',?,?)").run(content, state);
    };
    try {
      put(decision(c, 2));
      const read = (delta = {}, now = 99) =>
        readApproved(dbPath, reg, { ...approved, ...delta }, 'parcel', now);
      assert.equal(read().content, decision(c, 2));
      for (const delta of [
        { vault: 'moved' },
        { revision: 3 },
        { expires: NaN },
        { entries: {} },
        { entries: { parcel: { ...approved.entries.parcel, id: 'other' } } },
      ])
        assert.equal(read(delta), null);
      assert.equal(read({}, 100), null);
      assert.equal(read({}, NaN), null);
      symlinkSync(dbPath, join(dir, 'link'));
      for (const name of ['link', 'missing'])
        assert.equal(readApproved(join(dir, name), reg, approved, 'parcel', 99), null);
      put(decision(c, 2), 'new');
      assert.equal(read(), null);
      put(decision(c, 1));
      assert.equal(read(), null);
      put(decision(c, 2) + ' extra');
      assert.equal(read(), null);
      put(decision(c, 2));
      db.exec("UPDATE items SET vault_id='other'");
      assert.equal(read(), null);
      put(decision(c, 2));
      db.exec("UPDATE meta SET value='9'");
      assert.equal(read(), null);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('ambiguous names, option injection and partial project matches cannot authorize a read', () => {
  assert.equal(resolveProject('PLOVER / Commerce'), c);
  assert.equal(resolveProject('PloverTest'), undefined);
  for (const query of ['--db', 'Plover Puffin', null, 'Plover\n', 'x'.repeat(121)])
    assert.throws(() => resolveProject(query));
});
test('an old rule requests refresh while a different source fails closed', () => {
  const row = { id: 'one', vaultId: 'scope', content: decision(c, 2) };
  assert.equal(validate(row, reg, c), row.content);
  assert.equal(validate({ ...row, content: decision(c, 1) }, reg, c), null);
  for (const delta of [
    { id: 'other' },
    { vaultId: 'other' },
    { content: 'Draft ' + row.content },
    { content: decision(cases[1], 2) },
  ])
    assert.throws(() => validate({ ...row, ...delta }, reg, c));
});
test('the corpus contains 120 conflicting notes and no approved distractors', () => {
  const files = Array.from({ length: 2100 }, (_, i) => noise(i));
  assert.equal(new Set(files).size, 2100);
  assert.equal(files.filter((x) => x.includes('rev 1.')).length, 120);
  assert(!files.some((x) => x.includes('| Approved |')));
});
test('the archive audit rejects missing or repeated agent sessions', () => {
  const runs = JSON.parse(
    readFileSync(new URL('../../../docs/decision-lab/scale/runs.json', import.meta.url)),
  );
  assert.throws(() => audit({ runs: runs.slice(1) }), /incomplete/);
  assert.throws(() => audit({ runs: [runs[1], ...runs.slice(1)] }), /duplicate/);
  assert.equal(median([3, 1, 2, 5]), 2.5);
});
