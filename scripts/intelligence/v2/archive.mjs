// Pack synthetic trial output for offline review. Never archive a real vault.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { openEvidence } from '../../../knowz/skills/knowz-auto/scripts/semantic.mjs';
const post = process.argv[3] === '--post';
for (const name of post ? ['dev', 'holdout'] : ['dev', 'fresh', 'third', 'holdout']) {
  const data = readFileSync(
    new URL(name === 'dev' ? '../independent.json' : name + '.json', import.meta.url),
  );
  const dir = join(process.argv[2], name);
  const trials = {};
  for (const file of readdirSync(dir).sort()) {
    if (
      !/^(?:(?:judge|compile|routes)-(?:codex|claude)|(?:batch|routed|single|recheck)-(?:codex|claude)-\d+|results)\.json$/.test(
        file,
      )
    )
      continue;
    const result = JSON.parse(readFileSync(join(dir, file)));
    if (result.usage) assert((result.usage.turns ?? 1) === 1 && (result.usage.commands ?? 0) === 0);
    trials[file.slice(0, -5)] = result;
  }
  const { cases, records } = JSON.parse(data);
  const index = openEvidence(records, [], { allowCatalog: true });
  for (const agent of ['codex', 'claude']) {
    const routes = trials['routes-' + agent].routes;
    assert.equal(routes.length, cases.length);
    for (let i = 0; i < cases.length; i += 20) {
      const trial = trials['routed-' + agent + '-' + i];
      trial.candidates = trial.group.map((id, j) => {
        const packet = index.packet(cases[id].query, { routes: routes[id] });
        assert.equal(Buffer.byteLength(JSON.stringify(packet.records)), trial.sizes[j]);
        assert.equal(packet.resolve(trial.picks[j]), trial.result[j]);
        return packet.records.map((_, k) => packet.resolve(k + 1));
      });
    }
  }
  const sha256 = createHash('sha256').update(data).digest('hex');
  writeFileSync(
    new URL('../../../docs/intelligence/v2/' + name + (post ? '-post.json' : '-final.json'), import.meta.url),
    JSON.stringify({ sha256, trials }, null, 2) + '\n',
    { flag: 'wx' },
  );
}
