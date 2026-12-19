import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, linkSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const script = 'knowz/skills/knowz-auto/scripts/memory.mjs';
const helper = fileURLToPath(new URL('../' + script, import.meta.url));

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'knowz memory '));
  const dir = join(home, 'project notes');
  mkdirSync(dir);
  const path = name => join(dir, name);
  function run(action, ...args) {
    const out = execFileSync(process.execPath, [helper, action, '--dir', dir, ...args], {
      cwd: home, env: { HOME: home, USERPROFILE: home, PATH: '', NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000, encoding: 'utf8',
    });
    return out && JSON.parse(out);
  }
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return { run, path, home, put: (name, text) => writeFileSync(path(name), text) };
}

test('both plugins include the same memory helper', () => {
  for (const path of [script, 'knowz/skills/knowz-auto/references/memory.md']) {
    assert.equal(readFileSync(new URL('../' + path, import.meta.url), 'utf8'),
      readFileSync(new URL('../plugins/' + path, import.meta.url), 'utf8'));
  }
});

test('baseline, burst coalescing, revision-specific review, revert and acknowledgment', t => {
  const { run, put } = fixture(t);
  put('retry.md', 'existing');
  assert.equal(run('scan').pending, 0);
  put('retry.md', 'first');
  put('retry.md', 'second');
  assert.equal(run('scan').pending, 1);
  const [item] = run('list');
  assert.equal(item.change, 'modified');
  assert.equal(run('show', item.revision).body, 'second');
  put('retry.md', 'third');
  assert.throws(() => run('ack', item.revision), /stale/i);
  assert.throws(() => run('show', item.revision), /stale/i);
  put('retry.md', 'existing');
  assert.equal(run('scan').pending, 0);
  put('second.md', 'fresh');
  assert.equal(run('scan').pending, 1);
  const [added] = run('list');
  assert.equal(added.change, 'added');
  assert.equal(run('ack', added.revision).pending, 0);
  assert.equal(run('scan').pending, 0);
});

test('index title edits, rename and removal remain reviewable without changing files', t => {
  const { run, put, path } = fixture(t);
  put('a.md', 'One decision');
  put('MEMORY.md', '- [Original](a.md)');
  run('scan');
  put('MEMORY.md', '- [New title](a.md)');
  assert.equal(run('scan').pending, 1);
  const [edit] = run('list');
  assert.equal(run('show', edit.revision).title, 'New title');
  run('ack', edit.revision);
  renameSync(path('a.md'), path('b.md'));
  put('MEMORY.md', '- [New title](b.md)');
  assert.equal(run('scan').pending, 1);
  const [move] = run('list');
  assert.equal(move.change, 'renamed');
  assert.equal(move.from, 'a.md');
  run('ack', move.revision);
  rmSync(path('b.md'));
  assert.equal(run('scan').pending, 1);
  const [gone] = run('list');
  assert.equal(gone.change, 'removed');
  assert.equal(run('show', gone.revision).body, undefined);
  assert.equal(run('ack', gone.revision).pending, 0);
});

test('skip personal notes, links and metadata-only edits. Keep bodies out of the ledger', t => {
  const { run, put, path, home } = fixture(t);
  const note = (type, date) => '---\nmetadata:\n  type: ' + type + '\n  modified: ' + date + '\n---\nprivate text';
  put('a.md', note('project', 1));
  run('scan');
  put('a.md', note('project', 2));
  put('user.md', note('user', 1));
  put('feedback.md', note('feedback', 1));
  put('b.md', note('reference', 3));
  put('.hidden.md', 'skip');
  if (process.platform !== 'win32') symlinkSync(path('b.md'), path('link.md'));
  assert.equal(run('scan').pending, 1);
  const [item] = run('list');
  assert.equal(item.file, 'b.md');
  assert.equal(run('show', item.revision).body, 'private text');
  assert.ok(!JSON.stringify(run('list')).includes('private text'));
  const root = join(home, '.knowz', 'memory-watch');
  for (const file of readdirSync(root)) assert.ok(!readFileSync(join(root, file)).includes('private text'));
});

test('an unavailable folder preserves the queue and remains stoppable', t => {
  const { put, run, path, home } = fixture(t);
  run('scan');
  put('first.md', 'pending');
  run('scan');
  renameSync(path(''), join(home, 'moved'));
  assert.throws(() => run('scan'));
  assert.equal(run('stop').pending, 1);
  assert.equal(run('list')[0].change, 'added');
});

test('detached watcher survives launcher exit, coalesces atomic saves and can be stopped', async t => {
  const { run, put, path, home } = fixture(t);
  const until = async predicate => {
    for (let i = 0; i < 50; i++) {
      if (predicate(run('status'))) return;
      await delay(100);
    }
    assert.fail('watcher did not reach expected state');
  };
  run('scan');
  assert.equal(run('hook'), '');
  assert.equal(run('status').running, false);
  try {
    assert.equal(run('start').started, true);
    await until(s => s.running);
    assert.equal(run('start').started, false);
    assert.equal(run('hook'), '');
    put('a.md', 'first');
    put('note.tmp', 'latest');
    renameSync(path('note.tmp'), path('a.md'));
    await until(s => s.pending === 1);
    const [item] = run('list');
    assert.equal(run('show', item.revision).body, 'latest');
    // A partial scan must retain unrelated files and respond to index-only edits.
    put('b.md', 'unrelated');
    await until(s => s.pending === 2);
    const other = run('list').find(entry => entry.file === 'b.md');
    run('ack', other.revision);
    put('a.md', 'changed');
    await until(s => s.pending === 1 && run('list')[0].revision !== item.revision);
    put('MEMORY.md', '- [Revised title](b.md)');
    await until(s => s.pending === 2);
    assert.equal(run('list').find(entry => entry.file === 'b.md').change, 'modified');
    rmSync(path('MEMORY.md'));
    await until(s => s.pending === 1);
    // The queue must advance even if there is no quiet window.
    const initial = run('list')[0].revision;
    let writes = 0;
    const writer = setInterval(() => put('a.md', 'continuous ' + (++writes)), 25);
    try {
      await delay(1000);
      const current = run('list');
      assert.equal(current.length, 1);
      assert.notEqual(current[0].revision, initial);
    } finally {
      clearInterval(writer);
    }
    assert.ok(writes > 0);
    put('b.md', 'x'.repeat(132000));
    await until(s => s.held === 1 && s.pending === 1);
    assert.deepEqual(run('list').map(row => row.file), ['a.md']);
    put('b.md', 'unrelated');
    await until(s => s.held === 0 && s.pending === 1);
    rmSync(path('b.md'));
    await until(s => s.held === 0 && s.pending === 2);
    assert.equal(run('list').find(row => row.file === 'b.md').change, 'removed');
    put('b.md', 'unrelated');
    await until(s => s.pending === 1);
  } finally {
    run('stop');
    await until(s => !s.running);
  }
  run('hook');
  await delay(250);
  assert.equal(run('status').enabled, false);
  put('a.md', 'offline change');
  // Simulate a previously enabled session whose worker has exited. Hold an
  // exclusive lock until the launcher returns. A synchronous hook would miss
  // the uncommitted enable and the worker would never come back.
  const root = join(home, '.knowz', 'memory-watch');
  const db = new DatabaseSync(join(root, readdirSync(root).find(f => f.endsWith('.sqlite'))));
  try {
    db.exec('BEGIN EXCLUSIVE; UPDATE state SET enabled=1');
    assert.equal(run('hook'), '');
    db.exec('COMMIT');
  } finally {
    db.close();
  }
  try {
    await until(s => s.running && s.pending === 1);
    assert.equal(run('show', run('list')[0].revision).body, 'offline change');
  } finally {
    run('stop');
    await until(s => !s.running);
  }
});

test('an oversized pending file is held, never removed or renamed, and requires a fresh review', t => {
  const { put, path, run } = fixture(t);
  put('decision.md', 'original');
  run('scan');
  put('decision.md', 'changed');
  run('scan');
  const [before] = run('list');
  put('decision.md', 'x'.repeat(132000));
  put('copy.md', 'original');
  const scan = run('scan');
  assert.deepEqual(scan.issues, [{ file: 'decision.md', reason: 'oversized' }]);
  assert.equal(run('status').held, 1);
  assert.deepEqual(run('list').map(i => i.change), ['added']);
  assert.throws(() => run('show', before.revision), /stale/i);
  assert.throws(() => run('ack', before.revision), /stale/i);
  rmSync(path('copy.md'));
  put('decision.md', 'changed');
  assert.equal(run('scan').held, 0);
  const [after] = run('list');
  assert.equal(after.change, 'modified');
  assert.notEqual(before.revision, after.revision);
  assert.throws(() => run('ack', before.revision), /stale/i);
  assert.equal(run('show', after.revision).body, 'changed');
  put('decision.md', 'original');
  assert.equal(run('scan').pending, 0);
  put('decision.md', 'x'.repeat(128 * 1024));
  assert.equal(run('scan').pending, 1);
});

test('holds preserve acknowledged baselines and skip ineligible filenames never tracked', t => {
  const { put, path, run, home } = fixture(t);
  put('a.md', 'original');
  run('scan');
  const cases = [
    ['excluded', '---\ntype: user\n---\nprivate body'],
    ['excluded', '---\n'],
    ['empty', ' '],
    ['unreadable', Buffer.from([0xff, 0xff])],
  ];
  for (const [reason, body] of cases) {
    put('a.md', body);
    put('untracked-private.md', body);
    const r = run('scan');
    assert.deepEqual(r.issues, [{ file: 'a.md', reason }]);
    assert.equal(r.pending, 0);
    assert.deepEqual(run('list'), []);
    put('a.md', 'original');
    assert.equal(run('scan').pending, 0);
  }
  put('a.md', '');
  run('scan');
  rmSync(path('a.md'));
  assert.equal(run('scan').held, 0);
  assert.equal(run('list')[0].change, 'removed');
  const root = join(home, '.knowz', 'memory-watch');
  for (const file of readdirSync(root)) {
    const bytes = readFileSync(join(root, file));
    for (const name of ['private body', 'untracked-private.md']) assert.ok(!bytes.includes(name));
  }
});

test('permission loss and unsafe links cannot authorize a removal or expose bytes', { skip: process.platform === 'win32' }, t => {
  const { run, put, path, home } = fixture(t);
  put('note.md', 'trusted');
  run('scan');
  chmodSync(path('note.md'), 0);
  assert.deepEqual(run('scan').issues, [{ file: 'note.md', reason: 'unreadable' }]);
  rmSync(path('note.md'));
  const other = join(home, 'other');
  writeFileSync(other, 'untrusted body');
  for (const link of [symlinkSync, linkSync]) {
    link(other, path('note.md'));
    assert.deepEqual(run('scan').issues, [{ file: 'note.md', reason: 'unsafe' }]);
    assert.deepEqual(run('list'), []);
    rmSync(path('note.md'));
  }
  put('note.md', 'trusted');
  assert.equal(run('scan').pending, 0);
});

test('unusable index suspends review without inventing titles, then heals', t => {
  const { run, put } = fixture(t);
  put('a.md', 'initial');
  put('MEMORY.md', '[Overview](a.md)');
  run('scan');
  put('MEMORY.md', 'x'.repeat(132000));
  assert.throws(() => run('scan'), /index/i);
  assert.equal(run('status').scanFailed, true);
  assert.deepEqual(run('list'), []);
  put('MEMORY.md', '[Overview](a.md)');
  assert.equal(run('scan').pending, 0);
  assert.equal(run('status').scanFailed, false);
});

test('old ledger upgrades preserve pending revisions and baseline', t => {
  const { run, put, home } = fixture(t);
  put('a.md', 'initial');
  run('scan');
  put('a.md', 'changed');
  run('scan');
  const root = join(home, '.knowz', 'memory-watch');
  const db = new DatabaseSync(join(root, readdirSync(root).find(f => f.endsWith('.sqlite'))));
  db.exec('CREATE TABLE old_notes AS SELECT file,base,original,seen,content FROM notes; DROP TABLE notes;' +
    'CREATE TABLE notes(file TEXT PRIMARY KEY, base TEXT, original TEXT, seen TEXT, content TEXT);' +
    'INSERT INTO notes SELECT * FROM old_notes; DROP TABLE old_notes;');
  db.close();
  const [candidate] = run('list');
  assert.equal(candidate.change, 'modified');
  assert.equal(run('show', candidate.revision).body, 'changed');
  assert.equal(run('ack', candidate.revision).pending, 0);
});
