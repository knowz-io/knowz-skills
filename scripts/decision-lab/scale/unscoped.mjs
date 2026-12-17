// Probe unhinted retrieval. Only the scorer sees the target project.
import { cases } from '../cases.mjs';
import { registry, dir, local } from './store.mjs';
import { writeFileSync, existsSync, mkdirSync, copyFileSync, constants, statSync } from 'node:fs';
import { join } from 'node:path';
import { localIndex } from '../../../knowz/skills/knowz-auto/scripts/lookup.mjs';
const queries = [
  [
    'domestic shipping',
    'free shipping threshold',
    'domestic orders ship free',
    'waive postage',
    'minimum subtotal before tax',
    'checkout shipping waiver',
  ],
  [
    'starvation',
    'jobs waiting',
    'queue priority',
    'oldest queuedAt first',
    'job dispatch fairness',
    'delay until priority override',
  ],
  [
    'replay window',
    'accepted event',
    'repeat suppression',
    'customer and code',
    'duplicate events',
    'replay interval seconds',
  ],
];
const reg = registry(),
  rows = [];
const base = join(dir, 'readonly'),
  file = join(base, 'local', 'study.db');
mkdirSync(join(base, 'local'), { recursive: true });
const db = join(dir, 'dense.sqlite');
if (existsSync(db + '-wal') && statSync(db + '-wal').size) throw Error('Wait for closed snapshot');
if (!existsSync(file)) copyFileSync(db, file, constants.COPYFILE_EXCL);
process.env.KNOWZ_CONFIG_DIR = base;
for (const [j, c] of cases.entries())
  for (const query of queries[j])
    for (const mode of ['hybrid', 'fts', 'vector', 'helper']) {
      const start = performance.now();
      const row = { task: c.key, mode, query };
      try {
        let hits;
        if (mode === 'helper') {
          const result = await localIndex({ query, profile: 'study', vault: reg.vault });
          if (result?.status !== 'ok') throw Error('unavailable');
          hits = result.hits.slice(0, 5);
        } else {
          hits = local('dense', reg.vault, 'local', 'search', query, '--mode', mode, '--limit', '5');
          if (hits.some((h) => h.vaultId !== reg.vault)) throw Error('scope');
        }
        if (hits.some((h) => h.snippet.includes('OUTSIDE_SCOPE'))) throw Error('scope');
        row.ms = Number((performance.now() - start).toFixed(3));
        row.rank = hits.findIndex((h) => h.id === reg.items[c.key]) + 1 || null;
        row.count = hits.length;
      } catch (e) {
        row.error = e.message === 'scope' ? 'scope' : 'unavailable';
      }
      rows.push(row);
    }
writeFileSync(join(dir, 'unscoped.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
for (const mode of new Set(rows.map((r) => r.mode))) {
  const group = rows.filter((r) => r.mode === mode);
  console.log(
    mode,
    'top1',
    group.filter((x) => x.rank === 1).length,
    'top5',
    group.filter((x) => x.rank).length,
    'errors',
    group.filter((x) => x.error).length,
  );
}
