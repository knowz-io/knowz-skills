import { grade } from './judge.mjs';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cases, arms } from './cases.mjs';
const dir = resolve(process.argv[2]);
const out = process.argv[3] && resolve(process.argv[3]);
const records = dir.endsWith('.json')
  ? JSON.parse(readFileSync(dir))
  : readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => JSON.parse(readFileSync(join(dir, f))));
const digest = (s) => createHash('sha256').update(s).digest('hex');
const median = (values) => {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null;
};
const seen = new Set();
const fields =
  'agent model arm task revision core compat current other delivered graph lookupMs modelMs input cached output commands turns cost'.split(
    ' ',
  );
const csv = [fields.join(',')];
const clean = [];
for (const r of records) {
  const key = [r.agent, r.arm, r.task, r.revision].join('-');
  assert(!seen.has(key), key);
  seen.add(key);
  assert(['claude', 'codex'].includes(r.agent) && arms.includes(r.arm) && [1, 2].includes(r.revision));
  const c = cases.find((t) => t.key === r.task);
  assert(c);
  if (r.error) {
    console.log('unscored', key);
    clean.push({ ...r, error: 'run or grading error' });
    continue;
  }
  if (r.delivered) assert.equal(r.digest, digest(c.rule(r.revision)));
  assert.deepEqual(grade(c, r.revision, r.src), r.score);
  const row = { ...r, ...r.score };
  csv.push(fields.map((k) => row[k] ?? '').join(','));
  clean.push(r);
}
const report = [];
for (const agent of ['codex', 'claude', 'both'])
  for (const arm of arms) {
    const all = records.filter((r) => (agent === 'both' || r.agent === agent) && r.arm === arm);
    const results = all.filter((r) => r.score);
    if (!all.length) continue;
    const count = (k) => results.filter((r) => !r.score[k].includes('0')).length;
    const sum = (k) => results.reduce((n, r) => n + r.score[k].split('1').length - 1, 0);
    const complete = (r) => ['core', 'compat', 'current'].every((k) => !r.score[k].includes('0'));
    const changed = results.filter((r) => r.revision === 2);
    report.push({
      agent,
      arm,
      attempts: all.length,
      scored: results.length,
      coreChecks: sum('core'),
      compatChecks: sum('compat'),
      policyChecks: sum('current'),
      core: count('core'),
      compat: count('compat'),
      policy: count('current'),
      accepted: results.filter(complete).length,
      changed: changed.length,
      adapted: changed.filter(complete).length,
      delivered: all.filter((r) => r.delivered).length,
      graph: all.filter((r) => r.graph).length,
      medianMs: median(results.map((r) => r.modelMs)),
      medianLookupMs: median(results.map((r) => r.lookupMs)),
      medianUncached: median(results.map((r) => r.input - r.cached)),
      medianInput: median(results.map((r) => r.input)),
      medianOutput: median(results.map((r) => r.output)),
      medianActions: median(results.map((r) => r.commands ?? r.turns)),
    });
  }
console.table(
  report
    .filter((r) => r.agent !== 'both')
    .map(({ agent, arm, attempts, accepted, adapted, medianMs, medianUncached, medianActions }) => ({
      agent,
      arm,
      attempts,
      accepted,
      adapted,
      medianMs,
      medianUncached,
      medianActions,
    })),
);
if (out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'runs.json'), JSON.stringify(clean, null, 2) + '\n');
  writeFileSync(join(out, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(out, 'attempts.csv'), csv.join('\n') + '\n');
}
