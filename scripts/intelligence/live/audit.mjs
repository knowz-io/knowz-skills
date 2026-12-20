// Replay submissions privately. Share only reviewed metrics, never answers, scope or raw tool output.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { cases } from '../../decision-lab/cases.mjs';
import { grade } from '../../decision-lab/judge.mjs';
import { pair, phases, encode, passed } from './protocol.mjs';
process.umask(0o077);
const root = realpathSync(process.argv[2]);
const read = (file) => JSON.parse(readFileSync(join(root, file + '.json')));
const ledger = read('relay');
assert.equal(ledger.version, 3);
assert.deepEqual(
  ledger.history.map((x) => x.revision),
  [1, 2, 3],
);
const authors = [],
  sessions = [];
for (const revision of [1, 2])
  for (const c of cases) {
    const row = read('producers/' + c.key + '-' + revision);
    const { author, task, ms, usage } = row;
    assert.equal(task, c.key);
    assert.equal(row.revision, revision);
    assert.equal(author, pair(task, revision).author);
    encode(c, revision, row.message, row.receipt);
    authors.push({ task, revision, author, ms, usage });
  }
const failureFile = join(root, 'producers/failures.jsonl');
const failures = existsSync(failureFile)
  ? readFileSync(failureFile, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
  : [];
let replayed = 0;
for (const [phase, [, v, arms]] of Object.entries(phases))
  for (const c of cases)
    for (const arm of arms) {
      const row = read('runs/' + [phase, c.key, arm].join('-'));
      assert.deepEqual([row.phase, row.task, row.arm, row.v], [phase, c.key, arm, v]);
      const { author, consumer } = pair(c.key, v);
      assert.deepEqual([row.author, row.consumer], [author, consumer]);
      if (row.source && !row.error) {
        assert.deepEqual(grade(c, v, row.source), row.score);
        replayed++;
      } else assert(!row.score);
      assert.equal(passed(row), row.passed);
      const { ms, started, pullMs, usage, calls, score, receipt, stopped, error } = row;
      sessions.push({
        phase,
        task: c.key,
        arm,
        v,
        author,
        consumer,
        started,
        ms,
        pullMs,
        usage,
        calls,
        score,
        receipt,
        stopped,
        error,
        passed: row.passed,
      });
    }
const zero = Math.min(...sessions.map((x) => x.started));
for (const row of sessions) row.started -= zero;
const refreshes = ['refresh', 'withdraw'].flatMap((stage) =>
  cases.map((c) => ({ stage, task: c.key, ...read(stage + '-' + c.key) })),
);
const report = {
  reversed: existsSync(join(root, 'reversed')),
  authors,
  failures,
  publications: ledger.history,
  sessions,
  replayed,
  interruption: read('interrupt'),
  refreshes,
};
writeFileSync(join(root, 'audit.json'), JSON.stringify(report, null, 2) + '\n');
console.log('Replayed', replayed, 'implementations.', sessions.length, 'session outcomes verified.');
