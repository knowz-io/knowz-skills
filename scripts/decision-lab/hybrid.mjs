// Opt-in hosted QA. Only the dedicated, synthetic decision lab is eligible.
// Time complete CLI invocations. Confirm a clean lab before changing local settings.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cases } from './cases.mjs';
import { connect } from './tenant.mjs';

const { verify, state, cli, measure, measureDirect } = connect();
verify();
assert.ok(state.vault && cases.every((c) => state.items[c.key]), 'Publish the synthetic lab first');
const scope = ['--vault', state.vault];
const status = () => cli('hybrid', 'status');
assert.equal(status().enabled, false);
const control = cli('hybrid', 'status', '--path', process.env.DECISION_LAB);
assert.ok(
  !control.enabled && control.root !== status().root,
  'Baseline requires an unconfigured lab parent',
);
const before = cli('sync', 'cache', ...scope);
assert.ok(before.items === undefined && before.refresh === 'idle', 'Use a lab with no snapshot');
const report = { topics: cases.length, correct: 0, live: [], warm: [], agent: [] };
const helper = (platform, c) => {
  const home = join(process.env.DECISION_LAB, 'hosted');
  const path = fileURLToPath(
    new URL(
      '../../' +
        (platform === 'codex' ? 'plugins/' : '') +
        'knowz/skills/knowz-auto/scripts/lookup.mjs',
      import.meta.url,
    ),
  );
  const proc = spawnSync(
    process.execPath,
    [path, '--mode', 'project', '--evidence', '--', c.topic],
    {
      cwd: home,
      timeout: 5500,
      encoding: 'utf8',
      env: {
        HOME: home,
        PATH: process.env.PATH,
        USER: process.env.USER,
        KNOWZ_CONFIG_DIR: join(home, '.knowz'),
      },
    },
  );
  assert.equal(proc.status, 0);
  const r = JSON.parse(proc.stdout);
  assert.ok(
    r.route?.source === 'cache' &&
      r.vaultId === state.vault &&
      r.hits[0]?.id === state.items[c.key],
    'Project helper missed the target',
  );
  report[platform] = (report[platform] ?? 0) + 1;
};
const query = (c, mode, ...flags) => {
  const { rows, source, ms } =
    mode === 'live'
      ? measureDirect(c.topic)
      : measure('search', c.topic, '--limit', '1', '--explain', ...flags);
  assert.equal(source, mode === 'live' ? 'cloud' : 'cache');
  assert.ok(
    rows.length === 1 &&
      rows[0].vaultId === state.vault &&
      rows[0].knowledgeId === state.items[c.key],
    'Missing, wrong, or out-of-scope first result',
  );
  report.correct++;
  report[mode].push(ms);
};
try {
  assert.equal(cli('hybrid', 'enable', ...scope, '--dry-run').dryRun, true);
  assert.equal(status().enabled, false);
  const start = performance.now();
  const result = cli('hybrid', 'enable', ...scope, '--agents');
  report.enableMs = Math.round(performance.now() - start);
  assert.equal(result.queued, 'queued');
  for (let i = 0; i < 30; i++) {
    const snapshot = status();
    if (snapshot.usable) break;
    assert.notEqual(snapshot.refresh, 'failed');
    await delay(200);
  }
  assert.equal(status().usable, true);
  report.readyObservedMs = Math.round(performance.now() - start);
  for (let round = 0; round < 5; round++) {
    for (const c of cases) {
      const order = report.live.length % 2 === 0 ? ['live', 'warm'] : ['warm', 'live'];
      for (const mode of order) query(c, mode);
    }
  }
  report.fasterPairs = report.warm.filter((ms, i) => ms < report.live[i]).length;
  for (const c of cases) {
    query(c, 'agent', '--agent');
    for (const platform of ['claude', 'codex']) helper(platform, c);
  }
  const miss = () => measure('search', 'unmatchedSyntheticTopic', '--explain');
  assert.equal(miss().source, 'cloud');
  assert.equal(cli('hybrid', 'enable', ...scope, '--fallback', 'none', '--wait').agents, false);
  assert.equal(miss().source, 'cache');
  assert.equal(cli('hybrid', 'refresh').fetched, 0);
  report.cloudFallback = true;
  report.privateMiss = true;
  for (const mode of ['live', 'warm', 'agent']) {
    const sorted = [...report[mode]].sort((a, b) => a - b);
    report[mode + 'MedianMs'] = sorted[Math.floor(sorted.length / 2)];
  }
} finally {
  cli('hybrid', 'disable', '--clear');
  assert.equal(status().enabled, false);
  assert.equal(cli('sync', 'cache', ...scope).usable, false);
}
console.log(JSON.stringify(report, null, 2));
