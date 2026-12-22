import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as nodeTest } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = 'knowz/skills/knowz-auto/scripts/lookup.mjs';
const helper = fileURLToPath(new URL('../' + script, import.meta.url));
const vault = 'aa000000-0000-0000-0000-000000000001';
const query = '--help $(touch nope) "a b"';
const args = ['--vault', vault, '--profile', 'coding-team'];
const local = { id: 'local-id', vaultId: vault, title: 'Local', updatedAt: '2026-01-02' };
const live = { knowledgeId: 'live-id', vaultId: vault, title: 'Live' };

nodeTest('the independently packaged Claude and Codex skills ship the same lookup', () => {
  assert.equal(readFileSync(helper, 'utf8'), readFileSync(new URL('../plugins/' + script, import.meta.url), 'utf8'));
});

// Stub only the CLI boundary, including the different local and live JSON shapes.
// No user profile, credentials or connection is required.
const test = process.platform === 'win32' ? nodeTest.skip : nodeTest;
function run(t, flags, responses, term = query) {
  const dir = mkdtempSync(join(tmpdir(), 'knowz lookup '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'calls'), '');
  if (responses.configured) {
    const folder=join(dir,'.knowz','hybrid-v1');
    mkdirSync(folder,{recursive:true});
    const root = responses.otherCheckout ? join(dir,'other') : realpathSync(dir);
    const id = createHash('sha256').update(root).digest('hex');
    writeFileSync(join(folder,id+'.json'),'{}');
  }
  writeFileSync(join(dir, 'knowz'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync('calls', JSON.stringify(args) + '\\n');
if (args[1] === '--agent' && !JSON.parse(process.env.RESPONSES).noScope) console.error('vaultId=${vault}');
if (args[1] === '--unified' || args[1] === '--agent') {
  console.error('private details');
  console.error('source=cache ageMs=700 refresh=idle');
}
const value = JSON.parse(process.env.RESPONSES)[args[0] === 'local' ? 'local' : 'live'];
if (value === 'hang') setTimeout(() => {}, 15000);
else if (value === 'large') console.log('x'.repeat(300000));
else if (value === 'denied') { console.error('failure=denied'); process.exitCode = 3; }
else if (value === 'network') { console.error('failure=network'); process.exitCode = 4; }
else if (value === 'auth') { console.error('private details'); process.exitCode = 3; }
else if (value === 'invalid') console.log('private details');
else console.log(JSON.stringify(value));
`, { mode: 0o755 });
  const result = spawnSync(process.execPath, [helper, ...flags, '--', term], {
    cwd: dir, encoding: 'utf8', timeout: 6000,
    env: { PATH: dir + ':' + process.env.PATH, HOME: dir, RESPONSES: JSON.stringify(responses) },
  });
  assert.ifError(result.error);
  assert.doesNotMatch(result.stderr + result.stdout, /private details/);
  const calls = readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  return { code: result.status, calls, ...(result.stdout ? JSON.parse(result.stdout) : {}) };
}

test('explicit CLI compatibility is SQLite FTS only with literal query, pinned profile and vault', t => {
  const result = run(t, [...args, '--cli-local'], { local: [local] });
  assert.deepEqual(result.calls, [[
    'local', 'search', '--driver', 'sqlite', '--mode', 'fts', '--profile', 'coding-team',
    '--vault', vault, '--limit', '8', '--json', '--', query,
  ]]);
  assert.equal(result.code, 0);
  assert.equal(result.hits[0].updatedAt, local.updatedAt);
  assert.deepEqual(result.status, { local: 'ok' });
});

test('live-only mode skips SQLite and distinguishes successful empty results', t => {
  const result = run(t, ['--vault', vault, '--mode', 'live'], { live: [] });
  assert.deepEqual(result.calls, [['search', '--research', '--explain', '--vault', vault, '--limit', '8', '--json', '--', query]]);
  assert.deepEqual(result.status, { live: 'ok' });
  assert.deepEqual(result.hits, []);
  assert.equal(result.code, 0);
});

test('hybrid ranks overlap first, deduplicates per source, prefers live text and bounds context', t => {
  const result = run(t, [...args, '--cli-local', '--mode', 'hybrid'], {
    local: [local, local, { ...local, id: 'both', title: 'Stale' }, { ...local, id: 'fifth' }],
    live: [live, { ...live, knowledgeId: 'both', title: 'Updated', snippet: 's'.repeat(500) },
      { ...live, knowledgeId: 'extra', title: 't'.repeat(200) }],
  });
  assert.equal(result.code, 0);
  assert.equal(result.calls.length, 2);
  for (const call of result.calls) {
    assert.deepEqual(call.slice(-9), ['--profile', 'coding-team', '--vault', vault, '--limit', '8', '--json', '--', query]);
  }
  assert.deepEqual(result.hits.map(h => h.id), ['both', 'live-id', 'local-id', 'extra']);
  assert.deepEqual(result.hits[0].sources, ['live', 'local']);
  assert.equal(result.hits[0].title, 'Updated');
  assert.equal(result.hits[0].snippet.length, 240);
  assert.equal(result.hits[3].title.length, 120);
});

test('drop mismatched and unscoped hits, flag incomplete coverage on both sources', t => {
  const result = run(t, [...args, '--cli-local', '--mode', 'hybrid'], {
    local: [{ ...local, vaultId: 'other' }, { ...local, vaultId: vault.toUpperCase() }],
    live: [{ ...live, vaultId: undefined }, { ...live, knowledgeId: null }],
  });
  assert.deepEqual(result.status, { local: 'filtered', live: 'filtered' });
  assert.deepEqual(result.hits.map(h => h.id), [local.id]);
});

test('a hung live search leaves usable local matches and stops at the budget', t => {
  const result = run(t, [...args, '--cli-local', '--mode', 'hybrid'], { local: [local], live: 'hang' });
  assert.equal(result.code, 0);
  assert.deepEqual(result.status, { local: 'ok', live: 'timeout' });
  assert.deepEqual(result.hits[0].sources, ['local']);
});

test('malformed output, auth failures and excessive output are not misses or retries', t => {
  const result = run(t, [...args, '--cli-local', '--mode', 'hybrid'], { local: 'invalid', live: 'auth' });
  assert.equal(result.code, 1);
  assert.deepEqual(result.status, { local: 'invalid', live: 'auth' });
  assert.equal(result.calls.length, 2);
  const large = run(t, [...args, '--cli-local'], { local: 'large' });
  assert.deepEqual(large.status, { local: 'oversize' });
  assert.equal(large.calls.length, 1);
});

test('empty SQLite plus a failed live lookup is incomplete, not a clean miss', t => {
  const result = run(t, [...args, '--cli-local', '--mode', 'hybrid'], { local: [], live: 'auth' });
  assert.equal(result.code, 1);
  assert.deepEqual(result.status, { local: 'ok', live: 'auth' });
  assert.deepEqual(result.hits, []);
});

test('bad scopes, modes and long queries never start a CLI', t => {
  for (const flags of [[], ['--vault', 'vault name'], [...args, '--mode', 'auto'], [...args, '--api-url', 'other']]) {
    const result = run(t, flags, {});
    assert.equal(result.code, 2);
    assert.deepEqual(result.calls, []);
  }
  assert.deepEqual(run(t, args, {}, 'a'.repeat(241)).calls, []);
});

test('evidence searches keep a specific symbol even below noisy fused hits', t=>{
 const liveHits=Array.from({length:5},(_,i)=>({...live,title:'Network retry',knowledgeId:String(i)}));
 liveHits.push({...live,title:'QueueReader',snippet:'Retry on transient timeout'});
 const result=run(t,[...args,'--mode','live','--evidence'],{live:liveHits},'QueueReader retry');
 assert.deepEqual(result.hits.map(h=>h.id),['live-id']);
 assert.equal(result.calls.length,1);
 assert.equal(run(t,[...args,'--mode','live','--evidence'],{live:liveHits},'UnknownReader retry').hits.length,0);
 assert.equal(run(t,[...args,'--mode','live','--evidence'],{live:liveHits},'"unknown queue" retry').hits.length,0);
});

test('visible identifier spelling variants survive evidence reranking', t=>{
 const flags=[...args,'--mode','live','--evidence'];
 const call=(title,term)=>run(t,flags,{live:[{...live,title,snippet:'retry'}]},term).hits.length;
 assert.equal(call('queue_reader','QueueReader retry'),1);
 assert.equal(call('QueueReader','queue_reader retry'),1);
 assert.equal(call('queue_readers','QueueReader retry'),0);
 assert.equal(call('config.demo.json','config.prod.json retry'),0);
});

test('missing evidence store never launches a mutating CLI fallback', t=>{
 const result=run(t,[...args,'--evidence'],{local:[local]},'Local');
 assert.equal(result.status.local,'unavailable');
 assert.deepEqual(result.calls,[]);
});

test('default local lookup leaves a missing store untouched', t=>{
 const result=run(t,args,{local:[local]},'Local');
 assert.equal(result.status.local,'unavailable');
 assert.deepEqual(result.calls,[]);
 assert.deepEqual(run(t,[...args,'--evidence','--cli-local'],{},'Local').calls,[]);
});

test('quoted negatives and excluded subjects take different paths', t=>{
 const flags=[...args,'--mode','live','--evidence'];
 const rows={live:[{...live,title:'Retry the backup job',snippet:'Do not retry.'}]};
 assert.equal(run(t,flags,rows,'retry not backup').hits.length,0);
 assert.equal(run(t,flags,rows,'"do not retry"').hits.length,1);
 assert.equal(run(t,flags,rows,'XMLParser retry').hits.length,0);
});

test('unified mode makes one scoped call and filters foreign rows', t => {
  const result = run(t, [...args, '--mode', 'unified'], {
    live: [live, { ...live, vaultId: 'other', knowledgeId: 'foreign' }],
  });
  assert.deepEqual(result.calls, [[
    'search', '--unified', '--explain', '--profile', 'coding-team', '--vault', vault,
    '--limit', '8', '--json', '--', query,
  ]]);
  assert.deepEqual(result.status, { unified: 'filtered' });
  assert.deepEqual(result.route, {source: 'cache', ageMs: 700, refresh: 'idle'});
  assert.equal(result.hits.length, 1);
  assert.deepEqual(result.hits[0].sources, ['unified']);
  assert.equal(result.hits[0].id, 'live-id');
});

test('unified mode requires explicit profile, refuses incompatible modes and never retries auth', t => {
  for (const flags of [['--vault', vault], [...args, '--stream'], [...args, '--project','project'], [...args, '--cli-local']]) {
    const r = run(t, [...flags, '--mode', 'unified'], {live: [live]});
    assert.equal(r.code, 2);
    assert.deepEqual(r.calls, []);
  }
  const r = run(t, [...args, '--mode', 'unified'], {live: 'auth'});
  assert.equal(r.code, 1);
  assert.deepEqual(r.status, { unified: 'auth' });
  assert.equal(r.calls.length, 1);
});

test('project lookup needs no routing file and enforces CLI attestation and bounded disclosure', t => {
  const flags = ['--mode','project'];
  const result = run(t,flags,{configured:true,live:[live,{...live,vaultId:'other'}]});
  assert.deepEqual(result.calls,[['search','--agent','--explain','--limit','8','--json','--',query]]);
  assert.deepEqual(result.status,{project:'filtered'});
  assert.equal(result.vaultId,vault);
  assert.deepEqual(result.route,{source:'cache',ageMs:700,refresh:'idle'});
  assert.equal(result.hits.length,1);
  assert.equal(result.hits[0].id,live.knowledgeId);
  const invalid = run(t,flags,{configured:true,noScope:true,live:[live]});
  assert.deepEqual(invalid.hits,[]);
  assert.deepEqual(invalid.status,{project:'invalid'});
  const absent = run(t,flags,{live:[live]});
  assert.deepEqual(absent.calls,[]);
  assert.deepEqual(absent.status,{project:'off'});
  const other = run(t,flags,{configured:true,otherCheckout:true,live:[live]});
  assert.deepEqual(other.calls,[]);
  for (const bad of [args,['--stream'],['--project','repo'],['--cli-local']]) {
    const blocked = run(t,[...flags,...bad],{configured:true,live:[live]});
    assert.equal(blocked.code,2);
    assert.deepEqual(blocked.calls,[]);
  }
});
test('live, unified and parallel modes respect hybrid consent and never force cloud', t => {
  for (const mode of ['live','hybrid','unified']) {
    const r=run(t,[...args,'--mode',mode],{configured:true,live:[live]});
    assert.equal(r.calls[0][1],'--agent');
    assert.ok(!r.calls[0].includes('--cloud'));
    assert.equal(r.route.source,'cache');
    const denied=run(t,[...args,'--mode',mode],{configured:true,live:'auth'});
    assert.equal(denied.calls.length,1);
    assert.equal(denied.code,1);
  }
});

test('reports denial and transport failure separately without retry or diagnostic text', t => {
  for (const live of ['denied', 'network']) {
    const result = run(t, [...args,'--mode','live'], { live });
    assert.equal(result.code, 1);
    assert.equal(result.calls.length, 1);
    assert.equal(result.status.live, live);
    assert.deepEqual(result.hits, []);
  }
});
