// Experimental local model comparison. Use synthetic development data only.
// The model gets no grade, item id, authority metadata, tool access or answer key.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const input = process.argv[2],
  json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const set = input.endsWith('.json') ? json(input) : null;
const questions = set?.cases ?? json(join(input, 'questions.json'));
const rows = set?.records ?? json(join(input, 'records.json')).filter((r) => r.state === 'active');
const child = spawn(process.argv[3], [], { stdio: ['pipe', 'pipe', 'inherit'] });
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
const decisions = [];
try {
  for (const [i, q] of questions.entries()) {
    const records = rows.filter((r) => ['tenant', 'project', 'vault'].every((k) => r[k] === q[k]));
    const message =
      records
        .map((r, n) => n + 1 + '. ' + r.title + ' (' + r.aliases.join(', ') + '). ' + (r.body ?? r.content))
        .join('\n') +
      '\nQuestion: ' +
      q.query;
    const start = performance.now();
    child.stdin.write(JSON.stringify(message) + '\n');
    let timer;
    const line = await Promise.race([
      lines.next(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Timeout')), 20000);
      }),
    ]).finally(() => clearTimeout(timer));
    if (line.done) throw Error('Reader stopped');
    const n = Number(line.value);
    decisions.push({
      qid: q.qid ?? i,
      id: records[n - 1]?.id ?? null,
      available: n === 0 || !!records[n - 1],
      ms: Math.round(performance.now() - start),
    });
    if (i % 16 === 15) console.error('Processed', i + 1);
  }
} finally {
  child.stdin.end();
  child.kill();
}
const answers = set ? null : json(join(input, 'labels.json'));
const totals = {};
for (const [i, d] of decisions.entries()) {
  const q = questions[i],
    target = set ? q.expected : answers[q.qid];
  const t = (totals[q.kind] ??= { n: 0, pass: 0, empty: 0, unavailable: 0 });
  t.n++;
  t.pass += Number(d.available && target === d.id);
  t.empty += Number(d.available && !d.id);
  t.unavailable += Number(!d.available);
}
console.log(
  JSON.stringify(
    {
      model: createHash('sha256')
        .update(readFileSync(new URL('reader.swift', import.meta.url)))
        .digest('hex'),
      totals,
      decisions,
    },
    null,
    2,
  ),
);
