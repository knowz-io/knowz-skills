import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fingerprint } from '../knowz/skills/knowz-auto/scripts/semantic.mjs';
import { openLocalEvidence } from '../knowz/skills/knowz-auto/scripts/local-evidence.mjs';
test('offline host binds selection to scope and approved digests on every disclosure', async (t) => {
  const orig = process.env.KNOWZ_CONFIG_DIR;
  const config = mkdtempSync(join(tmpdir(), 'knowz-snapshot-'));
  process.env.KNOWZ_CONFIG_DIR = config;
  mkdirSync(join(config, 'local'));
  const db = new DatabaseSync(join(config, 'local', 'work.db'));
  t.after(() => {
    db.close();
    rmSync(config, { recursive: true, force: true });
    if (orig === undefined) delete process.env.KNOWZ_CONFIG_DIR;
    else process.env.KNOWZ_CONFIG_DIR = orig;
  });
  const vault = 'aaaaaaaa-1111-4111-8111-111111111111';
  db.exec(
    "CREATE TABLE meta(key TEXT,value TEXT);INSERT INTO meta VALUES('schemaVersion','8');CREATE TABLE items(id TEXT PRIMARY KEY,vault_id TEXT,title TEXT,content TEXT,tags TEXT,sync_state TEXT);",
  );
  db.prepare("INSERT INTO items VALUES('x',?,'quota','five minutes','[]','synced')").run(vault);
  const digest = fingerprint({ id: 'x', title: 'quota', content: 'five minutes' });
  const binding = { vault, profile: 'work', approved: [{ id: 'x', digest }], authorize: () => true };
  const host = openLocalEvidence(binding);
  assert.deepEqual(await host.catalog(), [[1, 'quota', []]]);
  const packet = await host.packet('duration', { routes: [1] });
  assert.equal(await packet.resolve(1), 'x');
  assert.equal(packet.records[0][3], 'five minutes');
  await assert.rejects(openLocalEvidence({ ...binding, authorize: async () => true }).catalog());
  await assert.rejects(openLocalEvidence({ ...binding, vault: vault.replace('a', 'b') }).catalog());
  db.exec("UPDATE items SET content='changed'");
  await assert.rejects(packet.resolve(1));
  await assert.rejects(host.catalog());
  db.exec("UPDATE items SET content='five minutes',sync_state='new'");
  await assert.rejects(openLocalEvidence(binding).catalog());
});
