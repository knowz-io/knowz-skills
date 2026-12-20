// Recompute the published comparisons without CLI, network or private transcripts.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cases } from '../../decision-lab/cases.mjs';
import { passed, phases } from './protocol.mjs';
import assert from 'node:assert/strict';

function median(values) {
  if (!values.length) return null;
  const a = [...values].sort((a, b) => a - b);
  return Math.round((a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2);
}
const arm = (row) => (['changed', 'withdrawn'].includes(row.phase) ? row.phase : row.arm);
function count(rows, fn) {
  return { successes: rows.filter(fn).length, total: rows.length };
}
export function summarize(runs) {
  for (const run of runs) {
    const expected = Object.entries(phases).flatMap(([phase, [, , arms]]) =>
      cases.flatMap((c) => arms.map((a) => [phase, c.key, a].join('-'))),
    );
    assert.deepEqual(run.sessions.map((r) => [r.phase, r.task, r.arm].join('-')).sort(), expected.sort());
    assert.equal(run.authors.length, 6);
    assert.equal(run.refreshes.length, 6);
    for (const row of run.sessions) assert.equal(row.passed, passed(row));
  }
  const rows = runs.flatMap((run) => run.sessions);
  const groups = {};
  for (const key of ['checked', 'offline', 'guide', 'stale', 'changed', 'withdrawn']) {
    const group = rows.filter((r) => arm(r) === key);
    const successes = group.filter(passed);
    groups[key] = {
      ...count(group, passed),
      completed: group.filter((x) => x.score || x.stopped).length,
      medianPassMs: median(successes.map((r) => r.ms)),
      medianReadMs: median(successes.flatMap((r) => r.calls.map((c) => c.ms))),
      medianPullMs: median(group.map((r) => r.pullMs).filter(Number.isFinite)),
      errors: group.filter((r) => r.error).length,
    };
  }
  const refs = runs.flatMap((run) => run.refreshes);
  const exact = (p) => p.clean && p.exact;
  // Use same project, revision, consumer and trial for every comparison. Missing usage isn't zero.
  const paired = runs
    .flatMap((run) =>
      cases.flatMap((c) =>
        [1, 2].map((v) =>
          run.sessions.filter(
            (row) => row.task === c.key && row.v === v && ['checked', 'offline', 'guide'].includes(arm(row)),
          ),
        ),
      ),
    )
    .filter((set) => set.length === 3 && set.every((r) => r.usage && passed(r)));
  const economics = {};
  for (const agent of ['codex', 'claude'])
    for (const key of ['checked', 'offline', 'guide']) {
      const cells = paired.flat().filter((x) => x.consumer === agent && x.arm === key);
      const sum = (f) => cells.reduce((n, r) => n + f(r), 0);
      economics[agent + '-' + key] = {
        sessions: cells.length,
        ms: sum((r) => r.ms),
        input: sum((r) => r.usage.input),
        cached: sum((r) => r.usage.cached),
        output: sum((r) => r.usage.output),
      };
    }
  return {
    authors: { verified: runs.length * 6, failedAttempts: runs.flatMap((run) => run.failures).length },
    groups,
    economics,
    staleMatchedOlderTests: count(
      rows.filter((r) => r.arm === 'stale'),
      (r) => /^1+$/.test(r.score?.other),
    ),
    interruption: count(
      runs.map((run) => run.interruption),
      (x) => x.killed && !x.complete && exact(x.resume) && exact(x.repeat),
    ),
    offlineOldBeforePull: count(refs, (r) => r.before.old),
    offlineChangedAfterPull: count(
      refs,
      (r) => exact(r.pull) && r.after.withheld && r.after.status === 'changed',
    ),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gate = process.argv[2] === '--gate';
  const paths = process.argv.slice(gate ? 3 : 2);
  if (!paths.length) throw Error('Supply at least one audited run');
  const summary = summarize(paths.map((path) => JSON.parse(readFileSync(path))));
  console.log(JSON.stringify(summary, null, 2));
  if (gate) {
    const { groups, interruption, offlineChangedAfterPull, offlineOldBeforePull, authors } = summary;
    const complete = (x) => x.total > 0 && x.successes === x.total;
    const checks = [
      groups.checked,
      groups.offline,
      groups.changed,
      groups.withdrawn,
      groups.guide,
      interruption,
      offlineChangedAfterPull,
      offlineOldBeforePull,
    ];
    if (!checks.every(complete) || authors.failedAttempts || groups.stale.errors) process.exitCode = 1;
  }
}
