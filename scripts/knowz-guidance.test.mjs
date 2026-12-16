import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { openGuidance } from '../knowz/skills/knowz-auto/scripts/guidance.mjs';
const root = 'knowz/skills/knowz-auto';
const script = resolve(root, 'scripts/guidance.mjs');
const vault = '10000000-0000-0000-0000-000000000001';
test('all auto helpers and reference files are identical in both distributions', () => {
  for (const folder of ['scripts', 'references']) {
    const dir = join(root, folder);
    assert.deepEqual(readdirSync(dir).sort(), readdirSync('plugins/' + dir).sort());
    for (const name of readdirSync(dir)) {
      const f = join(dir, name);
      assert.deepEqual(readFileSync(f), readFileSync('plugins/' + f), name);
    }
  }
});
function setup(t) {
  const top = realpathSync(mkdtempSync(join(tmpdir(), 'guidance work ')));
  const home = join(top, 'private'),
    cwd = join(top, 'project'),
    config = join(home, '.knowz');
  mkdirSync(join(config, 'local'), { recursive: true });
  mkdirSync(cwd);
  const db = new DatabaseSync(join(config, 'local', 'work.db'));
  t.after(() => {
    db.close();
    rmSync(top, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT);INSERT INTO meta VALUES('schemaVersion','8');CREATE TABLE items(id TEXT PRIMARY KEY,vault_id TEXT,title TEXT,content TEXT)",
  );
  const insert = db.prepare('INSERT INTO items VALUES(?,?,?,?)');
  for (let i = 0; i < 5; i++) insert.run('i' + i, vault, 'item' + i, 'evidence' + i);
  insert.run('foreign', 'other', 'bad', 'secret');
  function invoke(args, input = '', expected = 0) {
    const r = spawnSync(process.execPath, [script, ...args], {
      cwd,
      env: { HOME: home, USERPROFILE: home, PATH: '', NODE_NO_WARNINGS: '1' },
      input,
      encoding: 'utf8',
      timeout: 4500,
    });
    assert.equal(r.status, expected, r.stderr);
    if (expected) assert.equal(r.stdout, '');
    return r.stdout ? JSON.parse(r.stdout) : null;
  }
  const args = ['--profile', 'work', '--vault', vault, 'i0', 'i1', 'i2', 'i3'];
  const hook = (extra = {}) =>
    invoke(
      ['session'],
      JSON.stringify({ hook_event_name: 'SessionStart', cwd, source: 'startup', ...extra }),
    );
  function approve() {
    const { digest, preview } = invoke(['review', ...args]);
    assert.equal(preview.records.length, 4);
    assert.equal(invoke(['approve', '--reviewed', digest, ...args]).status, 'approved');
  }
  return { home, cwd, db, invoke, args, hook, approve };
}
test('local approval binds exact records and cwd. Session output carries no unrelated metadata', (t) => {
  const { cwd, home, db, hook, approve, invoke } = setup(t);
  assert.equal(hook(), null);
  approve();
  const dir = join(home, '.knowz-guidance');
  const file = join(dir, readdirSync(dir)[0]);
  const saved = readFileSync(file, 'utf8');
  assert.doesNotMatch(saved, /evidence/);
  assert.equal(hook({ cwd: home }), null);
  assert.equal(hook({ hook_event_name: 'UserPromptSubmit' }), null);
  assert.equal(invoke(['session'], 'broken'), null);
  const { hookSpecificOutput: out } = hook({ prompt: 'private' });
  assert.equal(out.hookEventName, 'SessionStart');
  assert.match(out.additionalContext, /evidence3/);
  assert.doesNotMatch(out.additionalContext, /secret|private|evidence4/);
  db.exec("UPDATE items SET content='changed' WHERE id='i2'");
  assert.deepEqual(Object.keys(hook()), ['systemMessage']);
  approve();
  assert.match(hook().hookSpecificOutput.additionalContext, /changed/);
  writeFileSync(file, JSON.stringify({ ...JSON.parse(saved), approvedAt: Date.now() - 8 * 86400000 }));
  db.exec("UPDATE items SET content='evidence2' WHERE id='i2'");
  assert.deepEqual(Object.keys(hook()), ['systemMessage']);
  invoke(['forget']);
  assert.equal(hook({ cwd }), null);
});
test('review rejects a stale approval, mixed scopes, duplicate IDs, oversized records and missing data', (t) => {
  const { db, invoke, args, approve, hook } = setup(t);
  const { digest } = invoke(['review', ...args]);
  db.exec("UPDATE items SET title='replaced' WHERE id='i0'");
  invoke(['approve', '--reviewed', digest, ...args], '', 1);
  for (const ids of [['i0', 'foreign'], ['i1', 'i1'], ['nonexistent'], ['i0', 'i1', 'i2', 'i3', 'i4']])
    invoke(['review', ...args.slice(0, 4), ...ids], '', 1);
  approve();
  db.prepare('UPDATE items SET content=? WHERE id=?').run('x'.repeat(4097), 'i1');
  invoke(['review', ...args], '', 1);
  assert.deepEqual(Object.keys(hook()), ['systemMessage']);
  db.exec("DELETE FROM items WHERE id='i0'");
  assert.deepEqual(Object.keys(hook()), ['systemMessage']);
});
test('resident host reports cancellation, invalid budgets and shutdown', async (t) => {
  const { cwd } = setup(t);
  const reader = openGuidance();
  t.after(() => reader.close());
  await assert.rejects(reader.get({ cwd, budgetMs: 0 }));
  const first = reader.get({ cwd, budgetMs: 1 });
  assert.equal((await reader.get({ cwd })).status, 'busy');
  assert.equal((await first).status, 'timeout');
  const again = reader.get({ cwd, budgetMs: 1000 });
  await reader.close();
  assert.equal((await again).status, 'closed');
  assert.equal((await reader.get({ cwd })).status, 'closed');
});
