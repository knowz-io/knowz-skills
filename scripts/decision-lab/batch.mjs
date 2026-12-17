import { cases, arms } from './cases.mjs';
import { attempt } from './agents.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
const folder = resolve(process.argv[2]),
  selected = process.argv[3].split(','),
  versions = process.argv[4].split(',').map(Number);
mkdirSync(folder, { recursive: true });
const file = (a, t, v, m) => join(folder, [a, t, v, m].join('-') + '.json');
const load = (...p) => JSON.parse(readFileSync(file(...p)));
const jobs = [];
for (let v of versions)
  for (let j = 0; j < cases.length; j++)
    for (let k = 0; k < selected.length; k++)
      for (let i = 0; i < 2; i++) {
        const c = cases[j],
          agent = ['codex', 'claude'][(i + j + v) % 2],
          arm = selected[(k + j + i) % selected.length];
        if (!arms.includes(arm)) throw Error('arm');
        const path = file(agent, c.key, v, arm);
        if (!existsSync(path))
          jobs.push(async () => {
            let extra = '',
              meta = {};
            if (arm === 'memory') {
              const note = load(agent, c.key, 1, 'repo').note;
              if (!note) throw Error('missing memory');
              extra = 'Prior session note (may be outdated): ' + note;
            }
            if (['sqlite', 'sqlitegraph'].includes(arm)) {
              const { read } = await import('./offline.mjs');
              const result = read(resolve(folder, '..'), c, v, arm === 'sqlitegraph');
              extra = result.text;
              meta = result.meta;
            }
            if (['search', 'graph'].includes(arm)) {
              const { retrieve } = await import('./tenant.mjs');
              const result = await retrieve(c, v, arm);
              extra = result.text;
              meta = result.meta;
            }
            const r = await attempt(agent, c, v, arm, extra, meta);
            writeFileSync(path, JSON.stringify(r, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
            console.log(agent, c.key, v, arm, r.score || r.error?.slice(0, 120), r.modelMs);
          });
      }
async function next() {
  while (jobs.length) await jobs.shift()();
}
const workers = await Promise.allSettled(
  Array.from({ length: Math.min(Number(process.env.WORKERS || 3), 4) }, next),
);
for (const worker of workers) if (worker.status === 'rejected') throw worker.reason;
