// Audit the complete design independently of execution order. No network access.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { arms, cases } from './cases.mjs';

const median = (xs) => {
  const sorted = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length
    ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
    : null;
};
const agents = ['claude', 'codex'];
export function audit(runs, handoffs) {
  const all = [...runs, ...handoffs];
  function once(rows, identity) {
    const matches = rows.filter((r) => Object.entries(identity).every(([k, v]) => r[k] === v));
    assert.equal(matches.length, 1, 'Missing or duplicate combination ' + JSON.stringify(identity));
    return matches[0];
  }
  for (const c of cases)
    for (const agent of agents) {
      for (const revision of [1, 2])
        for (const arm of arms) once(runs, { agent, revision, task: c.key, arm });
      for (const mode of ['old', 'fresh', 'sqlite', 'hosted'])
        once(handoffs, { agent, mode, task: c.key, from: agents.find((a) => a !== agent) });
    }
  assert.equal(runs.length, 96);
  assert.equal(handoffs.length, 24);
  for (const r of all) {
    assert(!r.error, 'Record collection failed. Review before export.');
    assert(Number.isFinite(r.modelMs) && r.modelMs > 0);
    const fixture = cases.find((c) => c.key === r.task);
    if (r.delivered) {
      const expected = fixture.rule(r.revision ?? 2);
      assert.equal(r.digest, createHash('sha256').update(expected).digest('hex'));
      assert(Number.isInteger(r.rank) && r.rank > 0);
    }
    if (r.graph) assert(['graph', 'sqlitegraph'].includes(r.arm) && r.delivered);
  }
  const stats = (rows) => ({
    attempts: rows.length,
    verified: rows.filter((r) => r.delivered).length,
    rankOne: rows.filter((r) => r.rank === 1).length,
    graph: rows.filter((r) => r.graph).length,
    answered: rows.filter((r) => r.outcome === 'completed').length,
    asked: rows.filter((r) => r.outcome === 'ask').length,
    medianSearchMs: median(rows.map((r) => r.searchMs)),
    medianLookupMs: median(rows.map((r) => r.lookupMs)),
    medianAgentMs: median(rows.map((r) => r.modelMs)),
  });
  const hosted = all.filter((r) => ['graph', 'search'].includes(r.arm) || r.mode === 'hosted');
  const local = all.filter((r) => ['sqlite', 'sqlitegraph'].includes(r.arm) || r.mode === 'sqlite');
  return {
    coding: runs.length,
    handoffs: handoffs.length,
    hosted: stats(hosted),
    local: stats(local),
    byStage: {
      original: stats(hosted.filter((r) => r.revision === 1)),
      updated: stats(hosted.filter((r) => r.revision === 2)),
      handoff: stats(hosted.filter((r) => r.mode === 'hosted')),
    },
    byHandoff: Object.fromEntries(
      ['old', 'fresh', 'sqlite', 'hosted'].map((m) => [m, stats(handoffs.filter((r) => r.mode === m))]),
    ),
    measuredClaudeUsd: +all.reduce((s, r) => s + (r.agent === 'claude' ? r.cost : 0), 0).toFixed(6),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2]);
  const read = (name) => JSON.parse(readFileSync(join(dir, name)));
  const result = audit(read('runs.json'), read('handoff.json'));
  if (process.argv.includes('--write'))
    writeFileSync(join(dir, 'audit.json'), JSON.stringify(result, null, 2) + '\n');
  else assert.deepEqual(read('audit.json'), result);
  console.log('Verified all combinations', result.coding, result.handoffs);
  console.table(result.byStage);
}
