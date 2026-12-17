// CLI-only, opt-in, synthetic test tenant. Never send agent transcripts to Knowz.
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { cases } from './cases.mjs';
import { caller } from './graph.mjs';
const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(process.argv[2]),
  folder = join(root, 'runs');
const state = () => JSON.parse(readFileSync(join(root, 'tenant.json')));
const run = (file, ...args) =>
  execFileSync(process.execPath, [join(here, file + '.mjs'), ...args], {
    env: { ...process.env, DECISION_LAB: root },
    stdio: 'inherit',
  });
const get = (a, t, v, m) => join(folder, [a, t, v, m].join('-') + '.json');
assert.equal(process.argv[3], '--run-hosted', 'Explicit --run-hosted required');
assert(state().tenant, 'Register a new tenant first');
for (const c of cases)
  for (const agent of ['codex', 'claude']) {
    for (const v of [1, 2]) {
      assert(existsSync(get(agent, c.key, v, 'repo')), 'Finish the native controls first');
      caller(root, c, v);
    }
  }
for (const v of [1, 2]) {
  if ((state().revision ?? 0) <= v) {
    run('tenant', 'publish', String(v));
    run('tenant', 'check');
    run('batch', folder, 'search,graph', String(v));
  }
  for (const c of cases)
    for (const agent of ['codex', 'claude'])
      for (const mode of ['search', 'graph']) {
        const row = JSON.parse(readFileSync(get(agent, c.key, v, mode)));
        assert(!row.error, 'Review failure before advancing');
      }
}
run('handoff', root, 'hosted');
run('replay', folder, join(root, 'verified'));
run('check-handoff', join(root, 'handoff'), join(root, 'verified'));
