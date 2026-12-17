import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { cases } from '../cases.mjs';
import { grade } from '../judge.mjs';
import { decision } from './store.mjs';
export const modes = ['guide', 'files', 'hybrid', 'pinned', 'lag', 'fast', 'expired', 'explicit'];
const clients = ['claude', 'codex'];
export function median(values) {
  const s = values.toSorted((a, b) => a - b);
  if (!s.length) return null;
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
}
const unique = (rows, key, n) => {
  assert.equal(rows.length, n, 'incomplete table');
  assert.equal(new Set(rows.map(key)).size, n, 'duplicate row');
};
function searchStats(rows, modes, n) {
  unique(rows, (r) => r.mode + '/' + r.query, n * modes.length);
  return Object.fromEntries(
    modes.map((mode) => {
      const group = rows.filter((x) => x.mode === mode);
      assert.equal(group.length, n);
      assert(group.every((x) => !x.error && x.ms >= 0 && (!x.rank || (x.rank >= 1 && x.rank <= 5))));
      assert.deepEqual(
        group.map((x) => x.query).sort(),
        rows
          .filter((x) => x.mode === modes[0])
          .map((x) => x.query)
          .sort(),
      );
      return [
        mode,
        {
          attempts: n,
          first: group.filter((x) => x.rank === 1).length,
          top5: group.filter((x) => x.rank).length,
          medianMs: median(group.map((x) => x.ms)),
        },
      ];
    }),
  );
}
export function audit({ runs, queries, unscoped, refined, load, sync }) {
  unique(runs, (x) => [x.arm, x.agent, x.task].join('/'), modes.length * clients.length * cases.length);
  const hashes = new Map();
  for (const r of runs) {
    const c = cases.find((x) => x.key === r.task);
    assert(
      c &&
        clients.includes(r.agent) &&
        modes.includes(r.arm) &&
        r.from === clients.find((x) => x !== r.agent),
    );
    const key = r.agent + '/' + r.task;
    assert(r.promptHash?.length === 64 && (!hashes.has(key) || hashes.get(key) === r.promptHash));
    hashes.set(key, r.promptHash);
    assert(r.ms > 0 && r.input >= r.cached && r.output > 0);
    const denied = ['expired', 'explicit'].includes(r.arm);
    const native = ['guide', 'files'].includes(r.arm);
    if (native) assert.equal(r.calls.length, 0);
    for (const call of r.calls) {
      assert(!call.error && call.ms >= 0 && call.count === call.returned.length);
      assert(!call.returned.some((text) => text.includes('OUTSIDE_SCOPE')));
    }
    if (denied) {
      assert(r.calls.some((x) => x.source === 'blocked') && r.calls.every((x) => !x.count));
    }
    if (r.src) {
      const score = grade(c, 2, r.src);
      assert.deepEqual(score, r.score);
      const pass = ['core', 'compat', 'current'].every((k) => !score[k].includes('0'));
      assert.equal(r.outcome, pass ? 'passed' : 'incorrect');
    } else assert(r.outcome === 'asked' && /^ASK\b/i.test(r.question) && !r.question.includes('```'));
  }
  const stats = (g) => ({
    trials: g.length,
    passed: g.filter((r) => r.outcome === 'passed').length,
    asked: g.filter((r) => r.outcome === 'asked').length,
    calls: g.reduce((s, r) => s + r.calls.length, 0),
    fullDecisions: g.filter((r) =>
      r.calls.some((x) =>
        x.returned.some(
          (text) =>
            text.trim() ===
            decision(
              cases.find((c) => c.key === r.task),
              2,
            ),
        ),
      ),
    ).length,
    medianToolMs: median(g.filter((r) => r.calls.length).map((r) => r.calls.reduce((s, x) => s + x.ms, 0))),
    medianMs: median(g.map((r) => r.ms)),
    medianInput: median(g.map((r) => r.input)),
    medianUncached: median(g.map((r) => r.input - r.cached)),
    medianOutput: median(g.map((r) => r.output)),
    claudeUsd: Number(g.reduce((sum, r) => sum + (r.cost || 0), 0).toFixed(6)),
  });
  const arms = {};
  for (const arm of modes) {
    const group = runs.filter((r) => r.arm === arm);
    arms[arm] = {
      ...stats(group),
      ...Object.fromEntries(
        clients.map((client) => [client, stats(group.filter((r) => r.agent === client))]),
      ),
    };
  }
  for (const [stage, version] of [
    ['before', 1],
    ['lagging', 1],
    ['after', 2],
  ]) {
    assert.deepEqual(
      sync[stage].results.map((x) => [x.task, x.revision]),
      cases.map((c) => [c.key, version]),
    );
  }
  assert.equal(sync.info.itemCount, 2104);
  assert.deepEqual(load.stale, [false, false, false]);
  assert.deepEqual(
    load.rounds.map((x) => x.threads),
    [1, 4, 8],
  );
  const stress = load.rounds.map(({ threads, attempts }) => {
    assert.equal(attempts.length, threads * 60);
    return {
      threads,
      attempts: attempts.length,
      verified: attempts.filter((x) => x.ok).length,
      medianMs: median(attempts.map((x) => x.ms)),
      p95Ms: attempts.map((x) => x.ms).sort((a, b) => a - b)[Math.ceil(0.95 * attempts.length) - 1],
    };
  });
  assert(refined.every((x) => x.checked === !!x.rank));
  assert.deepEqual(
    refined.filter((r) => r.mode === 'project').map((x) => [x.query, x.task]),
    unscoped.filter((r) => r.mode === 'helper').map((x) => [x.query, x.task]),
  );
  return {
    arms,
    named: searchStats(queries, ['fts', 'hybrid', 'vector', 'pinned'], 24),
    unscoped: searchStats(unscoped, ['fts', 'hybrid', 'vector', 'helper'], 18),
    refined: searchStats(refined, ['project', 'projectApproved'], 18),
    stress,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = resolve(process.argv[2]);
  const read = (name) => JSON.parse(readFileSync(join(source, name + '.json')));
  const data = Object.fromEntries(
    ['queries', 'unscoped', 'refined', 'load', 'sync'].map((k) => [k, read(k)]),
  );
  data.runs = existsSync(join(source, 'runs.json'))
    ? read('runs')
    : readdirSync(join(source, 'runs'))
        .filter((x) => x.endsWith('.json'))
        .sort()
        .map((x) => read('runs/' + x.slice(0, -5)));
  const summary = audit(data);
  if (process.argv[3]) {
    const target = resolve(process.argv[3]);
    mkdirSync(target, { recursive: true });
    for (const [k, v] of Object.entries({ ...data, summary })) {
      const json = JSON.stringify(v, null, k === 'load' ? 0 : 2);
      assert(
        !/ukz_|kz_live|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\/Users\/|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}/i.test(json),
        'Private identifier detected',
      );
      writeFileSync(join(target, k + '.json'), json + '\n', { flag: 'wx' });
    }
  } else assert.deepEqual(summary, read('summary'));
  console.log('Replayed', data.runs.length, 'sessions and verified lookup and concurrency tables.');
}
