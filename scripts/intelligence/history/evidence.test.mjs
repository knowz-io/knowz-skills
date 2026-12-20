// Offline consistency check, independent of npm, Git siblings and model credentials.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) =>
  readFileSync(new URL('../../../docs/intelligence/history/' + name, import.meta.url), 'utf8');
const cases = JSON.parse(read('replay.json'));
const trials = read('trials.jsonl')
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x));

test('all three parents exhibit regressions and the original fixes clear them', () => {
  assert.deepEqual(
    cases.map((c) => [c.task, c.before.fail, c.after.pass]),
    [
      ['startup', 1, 11],
      ['installer', 1, 5],
      ['retention', 2, 3],
    ],
  );
  for (const c of cases) {
    assert.equal(c.after.fail, 0);
    assert.equal(c.before.pass + c.before.fail, c.after.pass);
    assert.equal(c.repairs.length, c.task === 'retention' ? 0 : 6);
  }
});

test('all twelve subscription trials are accounted for, including failed patches', () => {
  assert.equal(trials.length, 12);
  const rows = [];
  for (const arm of ['native', 'knowz', 'direct']) {
    for (const agent of ['claude', 'codex']) {
      const s = { agent, arm, success: 0, input: 0, cached: 0, output: 0, ms: 0 };
      for (const c of cases.filter((c) => c.task !== 'retention')) {
        const same = (x) => x.arm === arm && x.agent === agent;
        const [trial] = trials.filter((x) => same(x) && x.task === c.task);
        const [result] = c.repairs.filter(same);
        assert.ok(trial?.code && result);
        assert.equal(result.pass + result.fail, c.after.pass);
        assert.equal(result.fail, Number(arm === 'native' && c.task === 'startup'));
        assert.deepEqual(
          trial.calls.map((x) => x.status),
          arm === 'knowz' ? ['ok'] : [],
        );
        s.success += Number(result.fail === 0);
        for (const key of ['input', 'cached', 'output', 'ms']) {
          assert.ok(Number.isSafeInteger(trial[key]) && trial[key] >= 0);
          s[key] += trial[key];
        }
      }
      rows.push(s);
    }
  }
  console.table(rows);
});
