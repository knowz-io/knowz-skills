import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cases, notes } from './fixtures/knowz-retrieval.mjs';

const helper = fileURLToPath(new URL('../knowz/skills/knowz-auto/scripts/lookup.mjs', import.meta.url));
const vault = 'aa000000-0000-0000-0000-000000000001';
const other = 'aa000000-0000-0000-0000-000000000002';

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'knowz-sqlite-'));
  const config = join(home, 'settings');
  const file = join(config, 'local', 'work.db');
  const env = { HOME: home, USERPROFILE: home, PATH: '', KNOWZ_CONFIG_DIR: config, NODE_NO_WARNINGS: '1' };
  mkdirSync(join(config, 'local'), { recursive: true });
  writeFileSync(join(config, 'config.json'), JSON.stringify({ activeProfile: 'work' }));
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    rmSync(home, { recursive: true, force: true });
  });
  db.exec(`
    CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
    INSERT INTO meta VALUES ('schemaVersion','8');
    CREATE TABLE items(id TEXT PRIMARY KEY, title TEXT, vault_id TEXT, updated_at TEXT);
    CREATE VIRTUAL TABLE items_fts USING fts5(item_id UNINDEXED, vault_id UNINDEXED,
      title, content, tags, tokenize='porter unicode61');`);
  const item = db.prepare('INSERT INTO items VALUES (?,?,?,?)');
  const index = db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)');
  for (const [title, body] of Object.entries(notes)) {
    item.run(title, title, vault, '2026-01-01');
    index.run(title, vault, title, body, '');
  }
  // Bad index rows in either direction cannot cross vault boundaries.
  for (const [i, [current, indexed]] of [[vault, other], [other, vault], [other, other]].entries()) {
    item.run('cross' + i, 'cross', current, '2026-01-01');
    index.run('cross' + i, indexed, 'cross', 'OtherVaultSecret', '');
  }
  function lookup(query, flags = [], expectedCode = 0) {
    // No CLI in PATH. An accidental fallback must fail this test.
    const result = spawnSync(process.execPath, [helper, '--vault', vault.toUpperCase(), ...flags, '--', query],
      { cwd: home, env, encoding: 'utf8', timeout: 4000 });
    assert.equal(result.status, expectedCode, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  }
  return { home, env, file, db, lookup };
}

test('read-only SQLite ranks the labeled corpus without invoking the CLI', t => {
  const { lookup, file } = fixture(t);
  const before = readFileSync(file);
  for (const [query, expected] of cases) {
    const { hits, status } = lookup(query);
    assert.equal(status.local, 'ok', query);
    assert.equal(hits[0]?.title ?? null, expected, query);
    assert.ok(hits.length <= 4);
  }
  assert.deepEqual(readFileSync(file), before);
});

test('scope, read contention, and incompatible schemas never become successful misses', t => {
  const { lookup, db, env } = fixture(t);
  assert.deepEqual(lookup('OtherVaultSecret').hits, []);
  env.KNOWZ_PROFILE = 'missing';
  assert.equal(lookup('backoff', [], 1).status.local, 'unavailable');
  assert.equal(lookup('backoff', ['--profile', 'work']).status.local, 'ok');
  delete env.KNOWZ_PROFILE;
  db.exec('BEGIN EXCLUSIVE');
  try {
    assert.equal(lookup('backoff', [], 1).status.local, 'busy');
  } finally {
    db.exec('ROLLBACK');
  }
  db.exec("UPDATE meta SET value='9'");
  assert.equal(lookup('backoff', [], 1).status.local, 'unavailable');
});

test('streaming delivers the local preview before live completion, then replaces it', {
  skip: process.platform === 'win32', timeout: 5000,
}, async t => {
  const { home, env } = fixture(t);
  const stub = join(home, 'knowz');
  // Hold the live response until the consumer proves it saw the first line.
  writeFileSync(stub, `#!/usr/bin/env node
const fs = require('node:fs');
const timer = setInterval(() => {
  if (!fs.existsSync('release')) return;
  clearInterval(timer);
  console.log(JSON.stringify([{knowledgeId:'dispatch.md', vaultId:'${vault}', title:'Latest'}]));
}, 10);`);
  chmodSync(stub, 0o755);
  env.PATH = home + ':' + process.env.PATH;
  const child = spawn(process.execPath, [helper, '--stream', '--mode', 'hybrid', '--vault', vault, '--', 'RetryBudget backoff'],
    { cwd: home, env, stdio: ['ignore', 'pipe', 'inherit'] });
  const frames = [];
  for await (const line of createInterface({ input: child.stdout })) {
    frames.push(JSON.parse(line));
    if (frames.length === 1) {
      assert.equal(frames[0].final, false);
      assert.equal(frames[0].status.live, 'pending');
      assert.equal(frames[0].hits[0].id, 'dispatch.md');
      assert.equal(existsSync(join(home, 'release')), false);
      writeFileSync(join(home, 'release'), '');
    }
  }
  assert.equal(frames.length, 2);
  assert.equal(frames[1].final, true);
  assert.equal(frames[1].hits[0].title, 'Latest');
  assert.deepEqual(frames[1].hits[0].sources, ['live', 'local']);
});

test('resident reader keeps decisions available when graph work stalls and re-reads changed notes',async t=>{
  const {env,db}=fixture(t);
  const {openContext}=await import('../knowz/skills/knowz-auto/scripts/context.mjs');
  let release;
  const reader=openContext({profile:'work',vault,configDir:env.KNOWZ_CONFIG_DIR,call:()=>new Promise(resolve=>{release=resolve})});
  t.after(()=>reader.close());
  const q={file:'lib/job.js',symbol:'RetryBudget',query:'RetryBudget worker',budgetMs:350};
  const started=reader.get(q);
  assert.equal((await reader.get(q)).status.local,'busy');
  let beats=0;
  const timer=setInterval(()=>beats++,5);
  const result=await started;
  clearInterval(timer);
  assert.ok(beats>2);
  assert.equal(result.notes[0].title,'dispatch.md');
  assert.equal(result.status.graph,'timeout');
  db.exec("UPDATE items_fts SET content='RetryBudget worker changed locally' WHERE item_id='dispatch.md'");
  const changed=await reader.get(q);
  assert.match(changed.notes[0].snippet,/changed locally/);
  assert.equal(changed.status.graph,'busy');
  release({nodes:[]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(result.status.graph,'timeout');
  await assert.rejects(reader.get({...q,file:'../secret'}));
});

test('project and approval anchors survive query relaxation without widening the vault',t=>{
  const {db,lookup}=fixture(t);
  for(const [id,text] of [['active','Acme Approved current rule'],['wrong','Other Approved queue'],['draft','Acme pending queue']]){
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id,id,vault,'2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id,vault,id,text,'');
  }
  const flags=['--project','Acme','--approved'];
  assert.deepEqual(lookup('queue',flags).hits,[]);
  assert.deepEqual(lookup('rule queue',flags).hits.map(x=>x.id),['active']);
  assert.deepEqual(lookup('current rule',flags).hits.map(x=>x.id),['active']);
  assert.deepEqual(lookup('!!!',flags).hits,[]);
  assert.deepEqual(lookup('UnknownWorker queue',flags).hits,[]);
  db.exec("UPDATE meta SET value='9'");
  assert.equal(lookup('queue',flags,1).status.local,'unavailable');
});

test('an exact scoped tag can locate a note without exposing unrelated tags', t=>{
 const {lookup,db}=fixture(t);
 db.exec(`ALTER TABLE items ADD COLUMN tags TEXT DEFAULT '[]';
 UPDATE items SET tags='["RebuildQueue","private-label"]' WHERE id='dispatch.md';
 UPDATE items_fts SET tags='RebuildQueue private-label' WHERE item_id='dispatch.md';`);
 const result=lookup('RebuildQueue',['--evidence']);
 assert.equal(result.hits[0]?.id,'dispatch.md');
 assert.doesNotMatch(JSON.stringify(result),/private-label/);
 db.exec("UPDATE items SET tags='[]' WHERE id='dispatch.md'");
 assert.equal(lookup('RebuildQueue',['--evidence']).hits.length,0);
});

test('scoped search keeps topic evidence, phrases and every required symbol separate from browsing', t => {
  const { db, lookup, home, env } = fixture(t);
  for (const [id,text] of [
    ['queue','Acme Approved queue retention policy, café support and 資料保護'],
    ['billing','Acme Approved invoice rounding uses whole cents'],
    ['other','Other Approved queue limits'],
    ['pending','Acme pending queue limits'],
    ['negative','Acme rejected batch deletion is not approved'],
    ['rival','Acme Approved invoice signatures are required'],
    ['long','Acme Approved ' + 'v'.repeat(100)],
  ]) {
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id,id,vault,'2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id,vault,id,text,'');
  }
  const flags = ['--project','Acme','--approved'];
  const ids = query => lookup(query,flags).hits.map(row => row.id);
  for (const query of ['the and is', 'the is absent', '!!!', 'Acme Approved', 'batch deletion',
    'queue "no policy"', 'queue "unterminated', 'queue UnknownActor', 'queue ' + 'the '.repeat(17) + 'UnknownActor',
    'queue ' + 'item '.repeat(17) + '"missing phrase"', 'retentionZ'.repeat(18)]) {
    assert.deepEqual(ids(query), [], query);
  }
  assert.deepEqual(ids('invoice rounding'), ['billing']);
  assert.deepEqual(ids('invoice "whole cents" missing'), ['billing']);
  assert.deepEqual(ids('queue absent'), ['queue']);
  assert.deepEqual(ids('café'), ['queue']);
  assert.deepEqual(ids('資料保護'), ['queue']);
  assert.deepEqual(ids('v'.repeat(100)), ['long']);
  const browse = spawnSync(process.execPath, [helper,'--vault',vault,...flags,'--mode','browse'], {
    cwd: home, env, encoding: 'utf8', timeout: 4000,
  });
  assert.equal(browse.status, 0);
  assert.deepEqual(JSON.parse(browse.stdout).hits.map(r => r.id).sort(), ['billing','long','queue','rival']);
});

test('Porter stemming cannot widen a project, label, phrase, symbol or topic', t => {
  const { db, lookup } = fixture(t);
  for (const [id, text] of [
    ['wrong-project','Acme Lab Approved queue'],
    ['wrong-label','Acme Labs Approve queue'],
    ['scope-only','Acme Labs Approved current rule'],
    ['valid','Acme Labs Approved billing RecordsHandler "customer invoices"'],
  ]) {
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id,id,vault,'2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id,vault,id,text,'');
  }
  const flags = ['--project','Acme Labs','--approved'];
  for (const query of ['queue','approve queue','approving queue','"approve" queue','lab queue','labs queue',
    'billing "customer invoice"','billing RecordsHandlers']) {
    assert.deepEqual(lookup(query,flags).hits,[],query);
  }
  db.prepare('INSERT INTO items VALUES (?,?,?,?)').run('oversize','oversize',vault,'2026-01-01');
  db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run('oversize',vault,'oversize',
    'Acme Labs Approved oversized ' + 'x'.repeat(262145),'');
  for (const term of ['oversized', 'approve queue']) {
    const result = lookup(term,flags,1);
    assert.equal(result.status.local,'filtered');
    assert.deepEqual(result.hits,[]);
  }
  assert.deepEqual(lookup('billing RecordsHandler "customer invoices"',flags).hits.map(r=>r.id),['valid']);
});

test('expanded identifiers must match informative words outside project, label and stop words', t => {
  const { db, lookup } = fixture(t);
  for (const [id,text] of [['one','Acme Approved current rule'],['multi','Acme Labs Approved current rule']]) {
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id,id,vault,'2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id,vault,id,text,'');
  }
  const failures = [];
  for (const [project, query] of [['Acme Labs','AcmeLabs queue'],['Acme','AcmeApproved queue'],
    ['Acme','ApprovedCurrent queue'],['Acme Labs','Acme_Labs queue'],['Acme','"Approved current" queue']]) {
    const hits = lookup(query,['--project',project,'--approved']).hits;
    if (hits.length) failures.push({query,ids:hits.map(h=>h.id)});
  }
  assert.deepEqual(failures,[]);
  assert.deepEqual(lookup('AcmeLabs rule',['--project','Acme Labs','--approved']).hits.map(h=>h.id),['multi']);
});

test('mandatory identifiers include Unicode case transitions and underscores at any position', t => {
  const { db, lookup } = fixture(t);
  for (const [id,text] of [['active','Acme Approved current rule'],['target','Acme Approved 資料_保護 ΔοκιμήΕργασία _internal cache_ missing_worker_more']]) {
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id,id,vault,'2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id,vault,id,text,'');
  }
  const search = term => lookup(term + ' rule',['--project','Acme','--approved']).hits.map(h=>h.id);
  for (const term of ['資料_不存在','_missing','missing_','ΔοκιμήΆγνωστη','ÉquipeProjet','worker2','_current','rule_', 'missing_worker', 'MissingWorker', '"_current"']) {
    assert.deepEqual(search(term),[],term);
  }
  for (const term of ['資料_保護','ΔοκιμήΕργασία','_internal','cache_']) assert.deepEqual(search(term),['target'],term);
});

test('scoped evidence preserves current tags and never emits raw search fields', t => {
  const { db, lookup } = fixture(t);
  db.exec(`ALTER TABLE items ADD COLUMN tags TEXT DEFAULT '[]';
    UPDATE items SET tags='["RebuildQueue","private-label"]' WHERE id='dispatch.md';
    UPDATE items_fts SET tags='RebuildQueue private-label', content='Acme Approved retry policy'
    WHERE item_id='dispatch.md';`);
  const flags = ['--project', 'Acme', '--approved', '--evidence'];
  const result = lookup('RebuildQueue', flags);
  assert.deepEqual(result.hits.map(h => h.id), ['dispatch.md']);
  assert.doesNotMatch(JSON.stringify(result), /private-label|indexTags|tagData|"body"/);
  db.exec("UPDATE items SET tags='[]' WHERE id='dispatch.md'");
  assert.deepEqual(lookup('RebuildQueue', flags).hits, []);
});

test('a bounded scan of stemmed candidates reports incomplete coverage', t => {
  const { db, lookup } = fixture(t);
  for (let i = 0; i < 33; i++) {
    const id = 'candidate' + i;
    db.prepare('INSERT INTO items VALUES (?,?,?,?)').run(id, id, vault, '2026-01-01');
    db.prepare('INSERT INTO items_fts VALUES (?,?,?,?,?)').run(id, vault, id, 'Acme Lab Approved queue', '');
  }
  const result = lookup('queue', ['--project', 'Acme Labs', '--approved'], 1);
  assert.equal(result.status.local, 'filtered');
  assert.deepEqual(result.hits, []);
});
