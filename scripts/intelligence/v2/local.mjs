// Exercise the CLI's SQLite implementation and the skill's scoped read path.
// No live profiles. Wall time excludes application and process startup.
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { openLocalEvidence } from '../../../knowz/skills/knowz-auto/scripts/local-evidence.mjs';
import { fingerprint } from '../../../knowz/skills/knowz-auto/scripts/semantic.mjs';
import { localIndex, merge } from '../../../knowz/skills/knowz-auto/scripts/lookup.mjs';
const root = resolve(process.argv[2], 'cli/packages');
const load = (name) => import(pathToFileURL(join(root, name, 'dist/index.js')));
const { TreeSitterIndexer } = await load('indexer');
const { SqliteStore } = await load('local-store');
const index = new TreeSitterIndexer();
const vault = 'aaaaaaaa-1111-4111-8111-111111111111';
const out = {};
for (const name of ['dev', 'fresh', 'third', 'holdout']) {
  const { records, cases } = JSON.parse(
    readFileSync(new URL(name === 'dev' ? '../independent.json' : name + '.json', import.meta.url)),
  );
  const config = mkdtempSync(join(tmpdir(), 'knowz-test-'));
  try {
    process.env.KNOWZ_CONFIG_DIR = config;
    mkdirSync(join(config, 'local'), { mode: 0o700 });
    const store = new SqliteStore(join(config, 'local', 'bench.db'), index.dim);
    const scores = (out[name] = {});
    const bench = async (label, run) => {
      const times = [],
        result = [];
      let correct = 0,
        found = 0,
        unanswered = 0;
      for (const c of cases) {
        const start = performance.now();
        const hits = await run(c.query);
        times.push(performance.now() - start);
        assert(hits.length <= 4 && hits.every((id) => records.some((r) => r.id === id)));
        result.push(hits);
        if (c.expected === (hits[0] ?? null)) correct++;
        if (c.expected && hits.includes(c.expected)) found++;
        if (!c.expected && !hits.length) unanswered++;
      }
      times.sort((a, b) => a - b);
      scores[label] = {
        n: cases.length,
        correct,
        found,
        unanswered,
        medianMs: times[Math.floor(times.length / 2)],
        p95Ms: times[Math.ceil(times.length * 0.95) - 1],
        result,
      };
    };
    await store.init();
    try {
      for (const { id, title, content, aliases } of records) {
        const text = [title, content, ...aliases].join(' ');
        await store.upsertItem({
          id,
          vaultId: vault,
          title,
          type: 'Note',
          contentHash: id,
          content,
          tags: aliases,
          updatedAt: '2026-01-01',
          syncState: 'synced',
        });
        await store.putChunks(id, [{ id, itemId: id, ordinal: 0, text }], [index.embedQuery(text)]);
      }
      for (const evidence of [false, true])
        await bench(evidence ? 'cliEvidence' : 'cli', async (q) =>
          (await store.hybridSearch(q, index.embedQuery(q), { vaultId: vault, limit: 4, evidence })).map(
            (h) => h.item.id,
          ),
        );
    } finally {
      await store.close();
    }
    for (const evidence of [false, true])
      await bench(evidence ? 'skillEvidence' : 'skill', async (query) => {
        const local = await localIndex({ vault, profile: 'bench', query });
        assert.equal(local?.status, 'ok');
        return merge({ local }, { evidence, query }).map((h) => h.id);
      });
    const { trials } = JSON.parse(
      readFileSync(
        new URL(
          '../../../docs/intelligence/v2/' +
            name +
            (['holdout', 'dev'].includes(name) ? '-post.json' : '-final.json'),
          import.meta.url,
        ),
      ),
    );
    const host = openLocalEvidence({
      profile: 'bench',
      vault,
      approved: records.map((r) => ({ id: r.id, digest: fingerprint(r) })),
      authorize: () => true,
    });
    try {
      for (const agent of ['codex', 'claude']) {
        const directory = await host.catalog();
        const routing = trials['routes-' + agent];
        assert.deepEqual(
          directory,
          records.map((r, i) => [i + 1, r.title, r.aliases]),
        );
        const times = [];
        let correct = 0;
        for (const [i, c] of cases.entries()) {
          const trial = trials['routed-' + agent + '-' + (i - (i % 20))];
          const start = performance.now();
          const packet = await host.packet(c.query, { routes: routing.routes[i] });
          const answer = await packet.resolve(trial.picks[i % 20]);
          times.push(performance.now() - start);
          assert.equal(Buffer.byteLength(JSON.stringify(packet.records)), trial.sizes[i % 20]);
          assert.equal(answer, trial.result[i % 20]);
          if (answer === c.expected) correct++;
        }
        times.sort((a, b) => a - b);
        scores[agent + 'Replay'] = {
          n: cases.length,
          correct,
          medianMs: times[Math.floor(times.length / 2)],
          p95Ms: times[Math.ceil(times.length * 0.95) - 1],
        };
      }
    } finally {
      host.close();
    }
  } finally {
    rmSync(config, { recursive: true, force: true });
  }
}
console.log(JSON.stringify(out, null, 2));
