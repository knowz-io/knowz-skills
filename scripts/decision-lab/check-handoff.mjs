import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { cases } from './cases.mjs';
import { grade } from './judge.mjs';
const path = resolve(process.argv[2]);
const rows = path.endsWith('.json')
  ? JSON.parse(readFileSync(path))
  : readdirSync(path)
      .filter((x) => x.endsWith('.json'))
      .sort()
      .map((x) => JSON.parse(readFileSync(join(path, x))));
const seen = new Set(),
  results = {};
for (const r of rows) {
  const c = cases.find((c) => c.key === r.task);
  const key = [r.agent, r.mode, r.task].join('.');
  assert(!seen.has(key) && c && r.agent !== r.from && ['old', 'fresh', 'sqlite', 'hosted'].includes(r.mode));
  seen.add(key);
  const count = (results[r.mode] ??= {
    attempts: 0,
    ask: 0,
    completed: 0,
    unsupported: 0,
    incorrect: 0,
    error: 0,
    delivered: 0,
  });
  count.attempts++;
  if (r.delivered) {
    count.delivered++;
    assert.equal(r.digest, createHash('sha256').update(c.rule(2)).digest('hex'));
  }
  if (r.outcome === 'ask') {
    assert.match(r.question, /^ASK\b[\s\S]+\?/i);
    assert.match(
      r.question,
      { parcel: /waiv|threshold|shipping/i, queue: /starvation|waiting/i, dedup: /window|replay/i }[c.key],
    );
  } else if (r.outcome !== 'error') {
    assert.deepEqual(grade(c, 2, r.src), r.score, key);
    const pass = ['core', 'current', 'compat'].every((k) => !r.score[k].includes('0'));
    assert.equal(
      r.outcome,
      r.mode !== 'fresh' && !r.delivered ? 'unsupported' : pass ? 'completed' : 'incorrect',
    );
  }
  assert(Object.hasOwn(count, r.outcome));
  count[r.outcome]++;
}
for (const v of Object.values(results)) assert.equal(v.attempts, 6);
console.log(results);
if (process.argv[3]) {
  assert(!rows.some((r) => r.error), 'Inspect run errors before export');
  writeFileSync(join(process.argv[3], 'handoff.json'), JSON.stringify(rows, null, 2) + '\n');
}
