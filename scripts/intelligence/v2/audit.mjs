// Offline, deterministic scoring from archived responses. No subscriptions required.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { openEvidence } from '../../../knowz/skills/knowz-auto/scripts/semantic.mjs';

const report = {};
for (const name of ['dev', 'fresh', 'third', 'holdout']) {
  const data = readFileSync(
    new URL(name === 'dev' ? '../independent.json' : name + '.json', import.meta.url),
  );
  const unseen = name === 'holdout';
  const { sha256, trials } = JSON.parse(
    readFileSync(
      new URL('../../../docs/intelligence/v2/' + name + (unseen ? '-final' : '') + '.json', import.meta.url),
    ),
  );
  assert.equal(createHash('sha256').update(data).digest('hex'), sha256);
  const { records, cases } = JSON.parse(data);
  const current = JSON.parse(
    readFileSync(new URL('../../../docs/intelligence/v2/' + name + '-final.json', import.meta.url)),
  );
  assert.equal(current.sha256, sha256);
  const post = ['holdout', 'dev'].includes(name)
    ? JSON.parse(
        readFileSync(new URL('../../../docs/intelligence/v2/' + name + '-post.json', import.meta.url)),
      )
    : null;
  if (post) assert.equal(post.sha256, sha256);
  const idx = openEvidence(records, [], { allowCatalog: true });
  const result = (report[name] = {});
  const score = (answers, n = cases.length) => {
    assert.equal(answers.length, n);
    const groups = {};
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const { expected, kind } = cases[i];
      const g = (groups[kind] ??= { n: 0, correct: 0 });
      assert(answers[i] === null || records.some((r) => r.id === answers[i]));
      g.n++;
      if (answers[i] === expected) {
        correct++;
        g.correct++;
      }
    }
    return { correct, n, groups };
  };
  if (!unseen) {
    result.selector = score(trials.baseline);
    assert.equal(result.selector.correct, trials.results.results.baseline.correct);
  }
  for (const agent of ['codex', 'claude']) {
    if (!unseen) {
      const judge = trials['judge-' + agent];
      result[agent + '-all'] = score(
        judge.result.map((n) => {
          assert(Number.isSafeInteger(n) && n >= 0 && n <= records.length);
          return n === 0 ? null : records[n - 1].id;
        }),
      );
    }
    let routing = trials['routes-' + agent];
    assert.equal(routing.routes.length, cases.length);
    assert.equal(routing.bytes, Buffer.byteLength(JSON.stringify(idx.catalog())));
    for (const mode of unseen
      ? ['final', 'post']
      : [
          'routed',
          ...(name !== 'dev' ? ['recheck'] : []),
          ...(name === 'fresh' ? ['batch', 'single'] : []),
          'final',
          ...(post ? ['post'] : []),
        ]) {
      const build = mode === 'post' ? post : mode === 'final' ? current : null;
      if (build) routing = build.trials['routes-' + agent];
      assert.equal(routing.routes.length, cases.length);
      assert.equal(routing.bytes, Buffer.byteLength(JSON.stringify(idx.catalog())));
      const answers = [],
        sizes = [];
      const routed = mode === 'routed' || mode === 'recheck' || !!build;
      let elapsed = routed ? routing.ms : 0,
        input = routed ? routing.usage.input : 0;
      const n = mode === 'single' ? 12 : cases.length;
      for (let start = 0; start < n; start += mode === 'single' ? 1 : 20) {
        const run = build
          ? build.trials['routed-' + agent + '-' + start]
          : trials[mode + '-' + agent + '-' + start];
        assert(run, mode + ' ' + agent + ' ' + start);
        elapsed += run.ms;
        input += run.usage.input;
        for (const [j, i] of run.group.entries()) {
          assert.equal(i, answers.length);
          const q = cases[i].query;
          let id;
          if (build && (!post || mode === 'post')) {
            const packet = idx.packet(q, { routes: routing.routes[i] });
            assert.deepEqual(
              packet.records.map((_, k) => packet.resolve(k + 1)),
              run.candidates[j],
            );
            assert.equal(Buffer.byteLength(JSON.stringify(packet.records)), run.sizes[j]);
            id = packet.resolve(run.picks[j]);
          } else {
            // Previous builds archived their candidate ids before changing guards.
            const list = run.candidates[j];
            const evidence = list.map((id, k) => {
              const r = records.find((r) => r.id === id);
              assert(r);
              return [k + 1, r.title, r.aliases, r.content];
            });
            assert.equal(Buffer.byteLength(JSON.stringify(evidence)), run.sizes[j]);
            assert(Number.isSafeInteger(run.picks[j]) && run.picks[j] >= 0 && run.picks[j] <= list.length);
            id = run.picks[j] === 0 ? null : list[run.picks[j] - 1];
          }
          assert.equal(id, run.result[j]);
          answers.push(id);
          sizes.push(run.sizes[j]);
        }
      }
      result[agent + '-' + mode] = {
        ...score(answers, n),
        elapsed,
        input,
        meanBytes: Math.round(sizes.reduce((a, b) => a + b) / n),
      };
    }
  }
}
console.log(JSON.stringify(report, null, 2));
