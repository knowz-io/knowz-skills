// Start both CLI surfaces and both installed-style skill entry points against
// an isolated SQLite store created by the platform build, without a login.
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = resolve(process.argv[2], 'cli/packages');
const home = mkdtempSync(join(tmpdir(), 'knowledge-e2e-'));
const config = join(home, 'config');
const db = join(config, 'local', 'default.db');
const env = {
  HOME: home,
  PATH: process.env.PATH,
  KNOWZ_CONFIG_DIR: config,
  KNOWZ_FORCE_FILE_KEYSTORE: '1',
  NODE_NO_WARNINGS: '1',
};
const vault = 'aaaaaaaa-1111-4111-8111-111111111111',
  other = 'bbbbbbbb-2222-4222-8222-222222222222';
try {
  mkdirSync(join(config, 'local'), { recursive: true, mode: 0o700 });
  Object.assign(process.env, env);
  delete process.env.KNOWZ_PG_DSN;
  const load = (name) => import(pathToFileURL(join(root, name, 'dist/index.js')));
  const { TreeSitterIndexer } = await load('indexer');
  const { SqliteStore } = await load('local-store');
  const { defaultConfig, saveConfig } = await load('core');
  saveConfig(defaultConfig());
  const index = new TreeSitterIndexer();
  const store = new SqliteStore(db, index.dim);
  await store.init();
  try {
    await store.upsertVaults([
      { id: vault, name: 'Demo' },
      { id: other, name: 'Unrelated' },
    ]);
    for (const [id, vaultId, title] of [
      ['ok', vault, 'PaymentQueue'],
      ['near', vault, 'PaymentQueueLegacy'],
      ['wrong', other, 'PaymentQueue'],
    ]) {
      const content = 'retry on transient failure';
      await store.upsertItem({
        id,
        vaultId,
        title,
        type: 'Note',
        contentHash: id,
        content,
        tags: [],
        updatedAt: '2026-01-01',
        syncState: 'synced',
      });
      await store.putChunks(id, [{ id, itemId: id, ordinal: 0, text: content }], [index.embedQuery(content)]);
    }
  } finally {
    await store.close();
  }
  const cli = join(root, 'cli/bin/run.js');
  const skill = 'knowz/skills/knowz-auto/scripts/lookup.mjs';
  for (const prefix of [
    [cli, 'search', '--local', '--db', db, '--json'],
    [cli, 'local', 'search', '--db', db, '--json'],
    [skill, '--profile', 'default'],
    ['plugins/' + skill, '--profile', 'default'],
  ]) {
    for (const [q, want] of [
      ['PaymentQueue retry', ['ok']],
      ['MissingQueue retry', []],
    ]) {
      const start = performance.now();
      const results = JSON.parse(
        execFileSync(process.execPath, [...prefix, '--vault', vault, '--evidence', '--', q], {
          env,
          timeout: 5000,
          stdio: ['ignore', 'pipe', 'pipe'],
        }),
      );
      assert.deepEqual(
        (results.hits ?? results).map((h) => h.id ?? h.knowledgeId),
        want,
      );
      console.log(prefix[0] === cli ? prefix[1] : prefix[0], q, Math.round(performance.now() - start), 'ms');
    }
  }
} finally {
  rmSync(home, { recursive: true, force: true });
}
