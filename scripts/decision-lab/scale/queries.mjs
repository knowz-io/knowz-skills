import { cases } from '../cases.mjs';
import { registry, dir } from './store.mjs';
import { lookup } from './search.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const reg = registry();
assert.equal(reg.revision, 2);
const rows = [];
const forms = [
  '',
  'production owner decision',
  'approved',
  'rev 2',
  'policy',
  'production',
  'owner',
  'current rule',
];
for (const [i, form] of forms.entries())
  for (const [j, c] of cases.entries()) {
    const query = (c.topic + ' ' + form).trim();
    const arms = ['hybrid', 'fts', 'vector', 'pinned'];
    for (let k = 0; k < 4; k++) {
      const mode = arms[(i + j + k) % 4];
      const result = { mode, query };
      try {
        const { docs, meta } = lookup(query, mode, reg);
        assert(!docs.some((d) => d.text.includes('OUTSIDE_SCOPE')));
        Object.assign(result, meta, { full: !!meta.rank && docs[meta.rank - 1].text.includes(c.rule(2)) });
      } catch (e) {
        result.error = e.message === 'Scope violation' ? 'scope' : 'failed';
      }
      rows.push(result);
    }
  }
writeFileSync(join(dir, 'queries.json'), JSON.stringify(rows, null, 2) + '\n', { flag: 'wx' });
for (const mode of new Set(rows.map((r) => r.mode))) {
  const group = rows.filter((r) => r.mode === mode);
  console.log(
    mode,
    'top1',
    group.filter((x) => x.rank === 1).length,
    'top5',
    group.filter((x) => x.rank).length,
    'full',
    group.filter((x) => x.full).length,
    'errors',
    group.filter((x) => x.error).length,
  );
}
