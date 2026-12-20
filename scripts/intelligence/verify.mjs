import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const input = JSON.parse(readFileSync(new URL('./independent.json', import.meta.url)));
const { decisions } = JSON.parse(
  readFileSync(new URL('../../docs/intelligence/reader-independent.json', import.meta.url)),
);
const checks = decisions.filter((d) => d.id !== null);
const messages = checks.map((d) => {
  const record = input.records.find((r) => r.id === d.id);
  return JSON.stringify(
    'Record: ' +
      record.title +
      ' (' +
      record.aliases.join(', ') +
      ') ' +
      record.content +
      '\nQuestion: ' +
      input.cases[d.qid].query,
  );
});
const start = performance.now();
const r = spawnSync(process.argv[2], [], {
  input: messages.join('\n') + '\n',
  encoding: 'utf8',
  timeout: 120000,
});
if (r.status !== 0) throw Error('Local verifier failed');
const verdicts = r.stdout.trim().split('\n').map(Number);
if (verdicts.length !== checks.length) throw Error('Missing output');
const totals = {};
for (const d of decisions) {
  const { expected, kind } = input.cases[d.qid];
  const i = checks.indexOf(d);
  const verdict = i === -1 ? 0 : verdicts[i];
  const t = (totals[kind] ??= { n: 0, pass: 0, withheld: 0, invalid: 0 });
  t.n++;
  if (!d.available || ![0, 1].includes(verdict)) t.invalid++;
  else {
    t.pass += Number((verdict ? d.id : null) === expected);
    t.withheld += Number(!verdict);
  }
}
console.log(
  JSON.stringify(
    {
      postHoc: true,
      totals,
      elapsedMs: performance.now() - start,
      verdicts: checks.map(({ qid }, i) => [qid, verdicts[i]]),
    },
    null,
    2,
  ),
);
