import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
  renameSync,
  symlinkSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, delimiter } from 'node:path';
const vault = '10000000-0000-0000-0000-000000000001';
const scope = ['--vault', vault, '--profile', 'work'];
const helper = resolve('knowz/skills/knowz-auto/scripts');
function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'decision-test-')));
  const project = join(home, 'project'),
    config = join(home, '.knowz');
  const pinDir = join(home, '.knowz-guidance');
  mkdirSync(project);
  mkdirSync(join(config, 'local'), { recursive: true });
  const db = new DatabaseSync(join(config, 'local', 'work.db'));
  t.after(() => {
    db.close();
    rmSync(home, { force: true, recursive: true });
  });
  db.exec(
    "CREATE TABLE meta(key,value); INSERT INTO meta VALUES ('schemaVersion','8'); CREATE TABLE items(id,vault_id,title,content,sync_state)",
  );
  db.prepare("INSERT INTO items VALUES ('one',?,'Terms','reviewed body','synced')").run(vault);
  const calls = join(home, 'calls');
  const env = {
    HOME: home,
    USERPROFILE: home,
    PATH: home + delimiter + process.env.PATH,
    KNOWZ_CONFIG_DIR: config,
    NODE_NO_WARNINGS: '1',
  };
  writeFileSync(
    join(home, 'knowz'),
    `#!/usr/bin/env node
const fs=require('node:fs'),a=process.argv.slice(2);
fs.appendFileSync('calls',JSON.stringify(a)+'\\n');
const mode=process.env.SCENARIO;
if(mode==='denied')process.exit(3);
if(mode==='hang')setTimeout(()=>{},5000);
else if(a[0]==='sync')console.log(JSON.stringify({pulled:1,conflicts:mode==='conflict'?[{}]:[]}));
else{
if(mode==='forget')for(const n of fs.readdirSync('.knowz-guidance'))fs.unlinkSync('.knowz-guidance/'+n);
console.log(JSON.stringify({id:mode==='wrong'?'other':'one',vaultId:mode==='foreign'?'other':'${vault}',title:'Terms',content:mode==='changed'?'private revision':'reviewed body'}))}
`,
    { mode: 0o700 },
  );
  function run(name, args, expected = 0, input = '') {
    const r = spawnSync(process.execPath, [join(helper, name + '.mjs'), ...args], {
      cwd: project,
      env,
      encoding: 'utf8',
      timeout: 6500,
      input,
    });
    assert.equal(r.status, expected, r.stderr + r.stdout);
    assert.doesNotMatch(r.stdout + r.stderr, /private revision|stale secret/);
    return r.stdout ? JSON.parse(r.stdout) : null;
  }
  const guidance = (args, ...opts) => run('guidance', args, ...opts);
  const lookup = (mode, code = 0) => run('lookup', [...scope, '--mode', mode], code);
  function approve(live = false) {
    const flags = [...scope, ...(live ? ['--check-live'] : []), 'one'];
    const { digest } = guidance(['review', ...flags]);
    guidance(['approve', '--reviewed', digest, ...flags]);
  }
  const log = () =>
    existsSync(calls)
      ? readFileSync(calls, 'utf8')
          .trim()
          .split('\n')
          .map((x) => JSON.parse(x))
      : [];
  return { db, env, log, approve, lookup, guidance, run, project, pinDir };
}
test('reviewed reads remain offline and require matching scope, synchronized rows and valid approval', (t) => {
  const { db, log, lookup, approve, run, pinDir } = fixture(t);
  assert.equal(lookup('reviewed', 1).status, 'off');
  approve();
  assert.equal(lookup('reviewed').hits[0].content, 'reviewed body');
  assert.equal(lookup('checked', 1).status, 'scope');
  assert.equal(
    run('lookup', ['--mode', 'reviewed', '--profile', 'other', '--vault', vault], 1).status,
    'scope',
  );
  db.exec("UPDATE items SET sync_state='new'");
  assert.deepEqual(lookup('reviewed', 1).hits, []);
  db.exec("UPDATE items SET sync_state='synced',content='stale secret'");
  assert.equal(lookup('reviewed', 1).status, 'changed');
  const path = join(pinDir, readdirSync(pinDir)[0]);
  const pin = JSON.parse(readFileSync(path));
  writeFileSync(path, JSON.stringify({ ...pin, approvedAt: 0 }));
  const expired = lookup('reviewed', 1);
  assert.equal(expired.retry, false);
  assert.match(expired.message, /expired/i);
  assert.deepEqual(log(), []);
});
test(
  'checked reads use approved live text on a stale store and withhold all content on verification failures',
  { skip: process.platform === 'win32' },
  (t) => {
    const { db, env, log, approve, lookup, guidance, project } = fixture(t);
    approve(true);
    assert.deepEqual(lookup('checked').hits[0].sources, ['local']);
    db.exec("UPDATE items SET content='stale secret'");
    const result = lookup('checked');
    assert.equal(result.verifiedLive, true);
    assert.deepEqual(result.hits[0].sources, ['live']);
    assert.equal(result.hits[0].content, 'reviewed body');
    assert.equal(lookup('reviewed', 1).status, 'scope');
    const hook = guidance(['session'], 0, JSON.stringify({ hook_event_name: 'SessionStart', cwd: project }));
    assert.deepEqual(Object.keys(hook), ['systemMessage']);
    assert.equal(log().length, 4);
    for (const [condition, reason] of Object.entries({
      changed: 'changed',
      wrong: 'invalid',
      foreign: 'invalid',
      denied: 'auth',
      hang: 'timeout',
      forget: 'unavailable',
    })) {
      env.SCENARIO = condition;
      const r = lookup('checked', 1);
      assert.equal(r.status, reason);
      assert.deepEqual(r.hits, []);
    }
    assert.equal(log().length, 10);
    for (const call of log())
      assert.deepEqual(call, ['knowledge', 'get', 'one', '--content', ...scope, '--json']);
  },
);
test(
  'refresh requires explicit retention consent, never pushes, refuses conflicts and leaves approval unchanged',
  { skip: process.platform === 'win32' },
  (t) => {
    const { guidance, env, log, db, approve, pinDir } = fixture(t);
    approve();
    const pin = join(pinDir, readdirSync(pinDir)[0]);
    const before = readFileSync(pin);
    const args = ['refresh', ...scope, '--allow-vault-pull'];
    guidance(['refresh', ...scope], 1);
    guidance(['refresh', '--vault', vault, '--profile', 'other', '--allow-vault-pull'], 1);
    assert.deepEqual(log(), []);
    assert.equal(guidance(args).selection, 'matched');
    env.SCENARIO = 'conflict';
    guidance(args, 1);
    delete env.SCENARIO;
    db.exec("UPDATE items SET content='private revision'");
    assert.equal(guidance(args, 1).selection, 'review-required');
    assert.deepEqual(readFileSync(pin), before);
    assert.equal(log().length, 3);
    for (const call of log()) assert.deepEqual(call.slice(0, 2), ['sync', 'pull']);
  },
);
test('new scope flags cannot silently choose a different lookup route', (t) => {
  const { run, log } = fixture(t);
  for (const flags of [
    ['--approved', '--', 'topic'],
    ['--project', 'P" OR 1', '--', 'topic'],
    ['--project', 'A', '--mode', 'live', '--', 'topic'],
    ['--mode', 'checked', '--', 'query'],
    ['--mode', 'reviewed', '--stream'],
  ]) {
    run('lookup', [...scope, ...flags], 2);
  }
  assert.deepEqual(log(), []);
});

test(
  'a live-only project can explicitly initialize its first local directory',
  { skip: process.platform === 'win32' },
  (t) => {
    const { approve, env, guidance, log, lookup } = fixture(t);
    const local = join(env.KNOWZ_CONFIG_DIR, 'local');
    renameSync(local, local + '-unused');
    approve(true);
    assert.equal(lookup('checked').hits[0].sources[0], 'live');
    assert.equal(existsSync(local), false);
    const args = ['refresh', ...scope, '--allow-vault-pull'];
    // The stub reports a pull without creating a record. Never claim a match.
    assert.equal(guidance(args, 1)?.selection, 'review-required');
    assert.equal(existsSync(local), true);
    assert.equal(log().filter((args) => args[0] === 'sync').length, 1);
    symlinkSync(join(env.KNOWZ_CONFIG_DIR, 'missing'), join(local, 'work.db'));
    guidance(args, 1);
    assert.equal(log().filter((args) => args[0] === 'sync').length, 1);
  },
);
test(
  'a valid offline approval from 0.16 can refresh only the original store',
  { skip: process.platform === 'win32' },
  (t) => {
    const { approve, pinDir, guidance, env, log, lookup } = fixture(t);
    approve();
    const path = join(pinDir, readdirSync(pinDir)[0]);
    const data = JSON.parse(readFileSync(path));
    delete data.store;
    writeFileSync(path, JSON.stringify(data));
    const args = ['refresh', ...scope, '--allow-vault-pull'];
    assert.equal(lookup('reviewed').status, 'ok');
    assert.equal(guidance(args).selection, 'matched');
    assert.equal(log().length, 1);
    const replacement = env.KNOWZ_CONFIG_DIR + '-new';
    renameSync(env.KNOWZ_CONFIG_DIR, replacement);
    env.KNOWZ_CONFIG_DIR = replacement;
    guidance(args, 1);
    assert.equal(log().length, 1);
  },
);
