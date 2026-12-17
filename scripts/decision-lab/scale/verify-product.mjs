// Smoke test only against the private synthetic lab. No changes to the normal agent HOME or store.
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  realpathSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { cases } from '../cases.mjs';
import { connect } from '../tenant.mjs';
import { dir, decision, registry } from './store.mjs';

assert.equal(process.argv[2], '--live-lab');
const { verify, state, cli } = connect();
verify();
const reg = registry();
assert(
  reg.revision === 2 &&
    reg.vault !== state.vault &&
    cli('vault', 'list').some((x) => x.id === reg.vault && x.name === 'Decision Lab • Policy changes'),
);
const work = realpathSync(mkdtempSync(join(tmpdir(), 'knowz-product-')));
const cwd = join(work, 'project'),
  config = join(work, '.knowz'),
  store = join(config, 'local', state.profile + '.db');
const scope = ['--profile', state.profile, '--vault', reg.vault];
const env = {
  PATH: work + ':' + process.env.PATH,
  HOME: work,
  USERPROFILE: work,
  KNOWZ_CONFIG_DIR: config,
  LABHOME: join(process.env.DECISION_LAB, 'hosted'),
  USER: process.env.USER,
};
const start = performance.now();
const run = (pkg, name, args) => {
  const script = fileURLToPath(
    new URL('../../../' + pkg + 'knowz/skills/knowz-auto/scripts/' + name + '.mjs', import.meta.url),
  );
  const r = spawnSync(process.execPath, [script, ...args], { cwd, env, timeout: 30000, encoding: 'utf8' });
  const result = JSON.parse(r.stdout || '{}');
  if (r.status !== 0)
    throw Error(
      name + ' ' + args[0] + ' ' + (result.status || 'unavailable') + ' ' + (result.selection || ''),
    );
  return result;
};
try {
  mkdirSync(cwd);
  mkdirSync(join(config, 'local'), { recursive: true });
  // Route only the CLI subprocess to the isolated account. All reads and the
  // scoped pull still use the installed CLI. Its explicit --db stays in work.
  writeFileSync(
    join(work, 'knowz'),
    '#!/bin/sh\nPATH=${PATH#*:}\nexport HOME="$LABHOME" KNOWZ_CONFIG_DIR="$LABHOME/.knowz"\nexec knowz "$@" --api-url https://api.knowz.io\n',
    { mode: 0o700 },
  );
  copyFileSync(join(dir, 'dense.sqlite'), store);
  const probes = JSON.parse(readFileSync(join(dir, 'unscoped.json'))).filter((r) => r.mode === 'helper');
  for (const pkg of ['', 'plugins/']) {
    let correct = 0;
    for (const { query, task } of probes) {
      const c = cases.find((x) => x.key === task);
      const result = run(pkg, 'lookup', [...scope, '--project', c.topic, '--approved', '--', query]);
      if (result.hits[0]?.id === reg.items[task]) correct++;
    }
    console.log(pkg ? 'Codex' : 'Claude', correct, 'of', probes.length, 'ranked first');
    assert.equal(correct, probes.length);
  }
  const items = cases.map((c) => reg.items[c.key]);
  const approval = (live) => {
    const args = [...scope, ...(live ? ['--check-live'] : []), ...items];
    const { preview, digest } = run('', 'guidance', ['review', ...args]);
    assert(preview.records.every((r, i) => r.id === items[i] && r.content.trim() === decision(cases[i], 2)));
    run('plugins/', 'guidance', ['approve', '--reviewed', digest, ...args]);
  };
  const test = (pkg, mode, source) => {
    const t = performance.now();
    const result = run(pkg, 'lookup', [...scope, '--mode', mode]);
    assert.equal(result.hits.length, 3);
    assert(
      result.hits.every(
        (h, i) => h.sources[0] === source && h.id === items[i] && h.content.trim() === decision(cases[i], 2),
      ),
    );
    console.log(mode, source, '3 verified', Math.round(performance.now() - t), 'ms');
  };
  approval(false);
  test('', 'reviewed', 'local');
  copyFileSync(join(dir, 'stale.sqlite'), store);
  approval(true);
  test('plugins/', 'checked', 'live');
  const report = run('', 'guidance', ['refresh', ...scope, '--allow-vault-pull']);
  assert.equal(report.selection, 'matched');
  console.log('CLI refresh matched', report.pulled, 'pulled');
  test('', 'checked', 'local');
  console.log('All checks passed', Math.round(performance.now() - start), 'ms');
} finally {
  rmSync(work, { recursive: true, force: true });
}
