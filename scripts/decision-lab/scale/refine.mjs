// Uses an additional trusted project binding. The name is supplied by the checkout.
import { cases } from '../cases.mjs';
import { registry, dir } from './store.mjs';
import { readApproved } from './fast.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { localIndex } from '../../../knowz/skills/knowz-auto/scripts/lookup.mjs';
const reg = registry(),
  rows = [];
const manifest = JSON.parse(readFileSync(join(dir, 'approved.json')));
process.env.KNOWZ_CONFIG_DIR = join(dir, 'readonly');
const queries = JSON.parse(readFileSync(join(dir, 'unscoped.json'))).filter((x) => x.mode === 'helper');
for (const { query, task } of queries) {
  const c = cases.find((x) => x.key === task);
  for (const mode of ['project', 'projectApproved']) {
    const start = performance.now();
    const scoped = '"' + c.topic + '" ' + (mode === 'projectApproved' ? '"Approved" ' : '') + query;
    const result = await localIndex({ query: scoped, profile: 'study', vault: reg.vault });
    if (result?.status !== 'ok') throw Error('Unavailable or mixed scope');
    const rank = result.hits.slice(0, 5).findIndex((h) => h.id === reg.items[task]) + 1 || null;
    const checked = !!rank && !!readApproved(join(dir, 'readonly', 'local', 'study.db'), reg, manifest, task);
    rows.push({ task, mode, query, rank, checked, ms: Number((performance.now() - start).toFixed(3)) });
  }
}
writeFileSync(join(dir, 'refined.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
for (const mode of ['project', 'projectApproved']) {
  const group = rows.filter((x) => x.mode === mode);
  console.log(
    mode,
    'first',
    group.filter((x) => x.rank === 1).length,
    'verified',
    group.filter((x) => x.checked).length,
  );
}
