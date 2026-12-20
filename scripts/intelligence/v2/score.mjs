import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepare, fingerprint } from '../../../knowz/skills/knowz-auto/scripts/semantic.mjs';
import { rank } from '../../../knowz/skills/knowz-auto/scripts/intelligence.mjs';
import assert from 'node:assert/strict';
const [input, dir] = process.argv.slice(2);
const read = (file) => JSON.parse(readFileSync(file));
const { records, cases } = read(input);
const run = (mode) => read(join(dir, mode + '.json'));
const expansions = run('compile-codex').result;
assert.equal(expansions.length, records.length);
const hints = expansions.map(([n, subject, facet, phrases], i) => {
  assert.equal(n, i + 1);
  return { digest: fingerprint(records[i]), subject, facet, phrases: Array.isArray(phrases) ? phrases : [] };
});
const t = performance.now();
const idx = prepare(records, hints);
const buildMs = performance.now() - t;
const raw = prepare(records);
const score = (answers) => {
  assert.equal(answers.length, cases.length);
  const groups = {};
  let correct = 0,
    found = 0,
    supported = 0;
  for (const [i, { expected, kind }] of cases.entries()) {
    const ids = answers[i];
    const g = (groups[kind] ??= { correct: 0, n: 0 });
    g.n++;
    if (expected === (ids[0] ?? null)) {
      g.correct++;
      correct++;
    }
    if (expected) {
      supported++;
      if (ids.includes(expected)) found++;
    }
  }
  return { correct, n: cases.length, groups, recall: [found, supported] };
};
const results = {};
for (const [name, f] of Object.entries({
  baseline: (q) => rank(q, records).map((r) => r.id),
  plain: (q) => raw.search(q, { strict: true }),
  expanded: (q) => idx.search(q, { strict: true }),
  candidates: (q) => idx.search(q),
})) {
  const times = [];
  let answers;
  for (let run = 0; run < 11; run++)
    answers = cases.map(({ query }) => {
      const start = performance.now();
      const ids = f(query);
      if (run) times.push(performance.now() - start);
      return ids;
    });
  times.sort((a, b) => a - b);
  if (name === 'candidates') writeFileSync(join(dir, 'pool.json'), JSON.stringify(answers) + '\n');
  results[name] = {
    ...score(answers),
    median: times[Math.floor(times.length * 0.5)],
    p95: times[Math.floor(times.length * 0.95)],
  };
}
for (const agent of ['codex', 'claude']) {
  const { result, ms, usage } = run('judge-' + agent);
  results[agent] = {
    ...score(
      result.map((n) => {
        assert(Number.isInteger(n) && n >= 0 && n <= records.length);
        return n ? [records[n - 1].id] : [];
      }),
    ),
    ms,
    usage,
  };
}
console.log({ buildMs });
for (const [name, { correct, n, groups, recall, median, p95, ms }] of Object.entries(results))
  console.log(
    name,
    correct,
    n,
    Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.correct])),
    recall,
    median,
    p95,
    ms,
  );
writeFileSync(join(dir, 'results.json'), JSON.stringify({ buildMs, results }, null, 2) + '\n');
