import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { cases } from '../cases.mjs';
import { connect } from '../tenant.mjs';
export const dir = join(process.env.DECISION_LAB || '.', 'scale');
const file = join(dir, 'registry.json');
const label = 'Decision Lab • Policy changes';
export function registry() {
  assert(process.env.DECISION_LAB || dir.startsWith('/'), 'Set DECISION_LAB to an absolute lab path');
  return JSON.parse(readFileSync(file));
}
export const decision = (c, v) => 'Production | Approved | Owner decision | ' + c.rule(v);
export function local(db, vault, ...args) {
  const base = join(dir, 'offline');
  mkdirSync(base, { recursive: true, mode: 0o700 });
  const env = {
    PATH: process.env.PATH,
    HOME: base,
    KNOWZ_CONFIG_DIR: join(base, '.knowz'),
    KNOWZ_FORCE_FILE_KEYSTORE: '1',
  };
  const raw = execFileSync(
    'knowz',
    [...args, '--json', '--vault', vault, '--profile', 'bench', '--db', join(dir, db + '.sqlite')],
    {
      env,
      cwd: base,
      encoding: 'utf8',
      timeout: 45000,
      maxBuffer: 4000000,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  return JSON.parse(raw);
}
export function publish(v) {
  assert([1, 2].includes(v));
  const { cli, verify, state } = connect();
  verify();
  const vaults = cli('vault', 'list');
  assert(
    vaults.some((x) => x.id === state.vault && x.name === 'Decision Lab • Engineering') &&
      state.revision === 2,
  );
  const reg = existsSync(file) ? registry() : { items: {} };
  function save() {
    writeFileSync(file + '.tmp', JSON.stringify(reg), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  }
  if (!reg.vault) {
    assert(v === 1 && !vaults.some((x) => x.name === label));
    reg.vault = cli(
      'vault',
      'create',
      label,
      '--description',
      'Isolated synthetic policy change experiment',
    ).id;
    assert(reg.vault && reg.vault !== state.vault);
    save();
  } else assert(reg.vault !== state.vault && vaults.some((x) => x.id === reg.vault && x.name === label));
  assert(!reg.revision || reg.revision <= v);
  const scope = ['--vault', reg.vault];
  for (const c of cases) {
    const read = () => {
      const item = cli('knowledge', 'get', reg.items[c.key], '--content', ...scope);
      assert(item.id === reg.items[c.key] && item.vaultId === reg.vault);
      return item.content.trim();
    };
    if (!reg.items[c.key]) {
      assert(v === 1);
      const item = cli(
        'knowledge',
        'create',
        c.topic + ' production owner decision',
        '--type',
        'Note',
        '--content',
        decision(c, v),
        ...scope,
      );
      reg.items[c.key] = item.id ?? item.knowledgeId;
      assert(reg.items[c.key]);
      save();
    } else {
      const prev = read();
      if (prev !== decision(c, v)) {
        assert(v === 2 && reg.revision === 1 && prev === decision(c, 1));
        cli('knowledge', 'update', reg.items[c.key], '--content', decision(c, v), ...scope);
      }
    }
    assert(read() === decision(c, v));
    console.log(c.topic, 'confirmed revision', v);
  }
  reg.revision = v;
  save();
}
export function pull(db) {
  const { verify, cli } = connect(),
    reg = registry();
  verify();
  const start = performance.now();
  const result = cli(
    'sync',
    'pull',
    '--vault',
    reg.vault,
    '--driver',
    'sqlite',
    '--db',
    join(dir, db + '.sqlite'),
    '--index',
  );
  const ms = Math.round(performance.now() - start);
  assert(!result.failed && !result.conflicts?.length);
  return { ms, pulled: result.pulled, skipped: result.skipped };
}
export function check(db, v) {
  const reg = registry();
  for (const c of cases) {
    const item = local(db, reg.vault, 'local', 'show', reg.items[c.key], '--content');
    assert(
      item.id === reg.items[c.key] && item.vaultId === reg.vault && item.content.trim() === decision(c, v),
      db + ' ' + c.topic + ' mismatched revision ' + v,
    );
  }
}
export function noise(i) {
  const c = cases[i % 3];
  const topic = [
    'domestic shipping waiver threshold',
    'queued job starvation priority',
    'customer event replay window',
  ][i % 3];
  const source = ['Archived production decision', 'Draft proposal', 'Staging only', 'Unapproved team note'][
    Math.floor(i / 3) % 4
  ];
  const project = i < 120 ? c.topic : 'Service' + (i % 153);
  return (
    source +
    ' | ' +
    project +
    ' | ' +
    topic +
    ' | reference ' +
    i +
    ' | ' +
    (i < 120 ? c.rule(1) : 'Example value ' + (10 + (i % 150)) + '. For discussion only.')
  );
}
export function seed() {
  const reg = registry(),
    dirName = join(dir, 'offline');
  assert(!existsSync(join(dir, 'dense.sqlite')), 'Choose a fresh store');
  mkdirSync(dirName, { recursive: true });
  const paths = Array.from({ length: 2100 }, (_, i) => {
    const f = 'memo-' + String(i).padStart(4, '0') + '.md';
    writeFileSync(join(dirName, f), noise(i));
    return f;
  });
  for (let i = 0; i < paths.length; i += 300)
    assert.equal(local('dense', reg.vault, 'ingest', 'add', ...paths.slice(i, i + 300)).length, 300);
  const canary = 'outside.md';
  writeFileSync(
    join(dirName, canary),
    'Production | Approved | Owner decision | Plover Siskin Puffin rev 2. OUTSIDE_SCOPE',
  );
  local('dense', '00000000-0000-4000-8000-000000000001', 'ingest', 'add', canary);
  console.log(local('dense', reg.vault, 'local', 'info'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert(process.env.DECISION_LAB);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.argv[2] === 'init') {
    publish(1);
    if (!existsSync(join(dir, 'dense.sqlite'))) seed();
    for (const db of ['dense', 'replica']) {
      console.log(db, pull(db));
      check(db, 1);
    }
  }
}
