// Offline development evaluation only. Reads pregenerated synthetic fixtures.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { rank } from '../../knowz/skills/knowz-auto/scripts/intelligence.mjs';
const source = process.argv[2];
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const challenge = source.endsWith('.json') ? read(source) : null;
const rows =
  challenge?.records ??
  read(join(source, 'records.json'))
    .filter((r) => r.state === 'active')
    .map((r) => ({ ...r, content: r.body }));
const questions = challenge?.cases ?? read(join(source, 'questions.json'));
const answers = challenge ? null : read(join(source, 'labels.json'));
const batch = questions.map(({ query, project, vault, tenant }) => ({
  query,
  items: rows.filter((r) => r.project === project && r.vault === vault && r.tenant === tenant),
}));
const modes = ['literal', 'selector'];
let vector;
if (process.argv[3]) {
  const inputs = new Set();
  for (const { query, items } of batch)
    rank(query, items, {
      vector: (s) => {
        inputs.add(s);
      },
    });
  const result = spawnSync(process.argv[3], [], {
    input: [...inputs].map((x) => JSON.stringify(x)).join('\n') + '\n',
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 16777216,
  });
  if (result.status !== 0) throw result.error ?? Error('Embedding unavailable');
  const values = result.stdout
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x));
  if (values.length !== inputs.size || !values.every((v) => v.length === 512 && v.every(Number.isFinite)))
    throw Error('Incomplete embeddings');
  const map = new Map([...inputs].map((s, i) => [s, values[i]]));
  vector = (s) => map.get(s);
  modes.push('semantic');
}
const runs = {};
for (const mode of modes) {
  const totals = {},
    details = [];
  batch.forEach(({ query, items }, i) => {
    const info = questions[i],
      expected = answers ? answers[info.qid] : info.expected;
    const kind = info.kind;
    if (expected !== null && !items.some((x) => x.id === expected)) throw Error('Invalid answer scope');
    const trace = [];
    // Literal phrase control uses only matching title, body or author alias.
    const hits =
      mode === 'literal'
        ? items
            .filter((r) => [r.title, ...r.aliases].some((s) => query.toLowerCase().includes(s.toLowerCase())))
            .slice(0, 4)
        : rank(query, items, {
            vector: mode === 'semantic' ? vector : undefined,
            trace: (t) => trace.push(t),
          });
    const ids = hits.map((r) => r.id);
    const pass =
      expected === null ? !ids.length : ids.slice(0, kind === 'paraphrase' ? 4 : 1).includes(expected);
    const t = (totals[kind] ??= { n: 0, pass: 0, empty: 0 });
    t.n++;
    t.pass += Number(pass);
    t.empty += Number(!ids.length);
    details.push({
      qid: info.qid ?? i,
      kind,
      ids,
      pass,
      ...(process.env.KNOWZ_TRACE === 'development' && !challenge
        ? { trace: trace.sort((a, b) => b.score - a.score).slice(0, 4) }
        : {}),
    });
  });
  runs[mode] = { totals, details };
}
const sha = (x) => createHash('sha256').update(x).digest('hex');
console.log(
  JSON.stringify(
    {
      candidate: sha(
        readFileSync(new URL('../../knowz/skills/knowz-auto/scripts/intelligence.mjs', import.meta.url)),
      ),
      fixture: sha(JSON.stringify([rows, questions, answers])),
      runs,
    },
    null,
    2,
  ),
);
