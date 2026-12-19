// Deterministic scoring of archived trials. No calls to coding clients.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cases } from '../decision-lab/cases.mjs';
import { grade } from '../decision-lab/judge.mjs';
const data = (file) => readFileSync(new URL('../../docs/intelligence/' + file, import.meta.url), 'utf8');
const fixture = JSON.parse(readFileSync(new URL('independent.json', import.meta.url)));
const summary = {};
const runs = JSON.parse(data('independent.json')).runs;
const reader = JSON.parse(data('reader-independent.json'));
for (const [arm, details] of Object.entries({
  ...Object.fromEntries(Object.entries(runs).map(([key, r]) => [key, r.details])),
  reader: reader.decisions,
})) {
  const table = {};
  assert.equal(details.length, fixture.cases.length);
  for (const [index, q] of fixture.cases.entries()) {
    const record = details[index];
    assert.equal(record.qid, index);
    const ids = record.ids ?? (record.id ? [record.id] : []);
    const counts = (table[q.kind] ??= { n: 0, first: 0, topFour: 0, unavailable: 0 });
    counts.n++;
    if (record.available === false) {
      counts.unavailable++;
      continue;
    }
    counts.first += Number((ids[0] ?? null) === q.expected);
    counts.topFour += Number(q.expected === null ? !ids.length : ids.slice(0, 4).includes(q.expected));
  }
  summary[arm] = table;
}
const clients = [];
for (const file of ['clients.jsonl', 'handoff.jsonl']) {
  const rows = data(file)
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(rows.length, 6);
  const seen = new Set();
  for (const r of rows) {
    const c = cases.find((c) => c.key === (r.key ?? 'queue'));
    assert.ok(c && r.src);
    const key = [r.agent, r.arm, c.key].join('-');
    assert(!seen.has(key));
    seen.add(key);
    if (file === 'handoff.jsonl') assert.equal(r.author, r.agent === 'claude' ? 'codex' : 'claude');
    const score = grade(c, 2, r.src);
    assert.deepEqual(score, r.score);
    assert.ok(['core', 'current', 'compat'].every((s) => /^1+$/.test(score[s])));
    if (r.arm === 'knowz') {
      assert.equal(r.calls.length, 1);
      assert.equal(r.calls[0].status, 'ok');
    } else assert.equal(r.calls.length, 0);
    clients.push({ file, key, input: r.input, cached: r.cached, output: r.output, ms: r.ms, pass: true });
  }
}
console.log(JSON.stringify({ summary, clients }, null, 2));
