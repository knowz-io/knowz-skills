import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openContext, readCallers } from '../knowz/skills/knowz-auto/scripts/context.mjs';
import { importIndex } from '../knowz/skills/knowz-auto/scripts/imports.mjs';
import { vault } from './builder-lab/common.mjs';

test('resident reader and fallback are mirrored', () => {
  for (const name of ['context', 'imports']) {
    const file = 'knowz/skills/knowz-auto/scripts/' + name + '.mjs';
    assert.deepEqual(readFileSync(file), readFileSync('plugins/' + file));
  }
});

test('page by edges, deduplicate nodes, reduce oversized requests and expose partial results', async () => {
  const calls = [];
  const mock = async (name, { limit, offset }) => {
    calls.push([limit, offset]);
    if (limit > 2) return { code: 'result_too_large' };
    return { nodes: [{ id: 'a' }, { id: offset ? 'b' : 'a' }], edges: [{}, {}], hasMore: offset === 0 };
  };
  assert.deepEqual(await readCallers(mock, { file: 'a.js', symbol: 'fn' }, undefined, 8), {
    nodes: [{ id: 'a' }, { id: 'b' }],
    partial: false,
  });
  assert.deepEqual(calls, [
    [8, 0],
    [4, 0],
    [2, 0],
    [2, 2],
  ]);
  assert.ok((await readCallers(mock, { file: 'a.js', symbol: 'fn' }, undefined, 2)).partial);
  await assert.rejects(readCallers(async () => ({ code: 'result_too_large' }), {}));
});

test('fallback follows named and default aliases without mixing modules or exposing bodies', () => {
  const find = importIndex([
    { file: 'lib/f.js', text: 'function f(){} export default f;' },
    { file: 'x.js', text: "import run from './lib/f.js'; run(3)" },
    { file: 'y.js', text: "import { f as run } from './lib/f.js'; run(3)" },
    { file: 'z.js', text: "import { f } from './lib/f.js'; // f()" },
    { file: 't.js', text: "import { f } from './another.js'; f(1)" },
    { file: '../z.js', text: "import f from '../lib/f.js'; f(1)" },
  ]);
  assert.deepEqual(find('lib/f.js', 'f'), ['x.js', 'y.js']);
  assert.deepEqual(find('lib/f.js', 'g'), []);
});

test('missing index, stale snippets and truncation stay explicit', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'reader-'));
  let stale = true;
  const reader = openContext({
    profile: 'lab',
    vault,
    configDir: dir,
    candidates: () => ['x.js'],
    call: async (name) => {
      if (name === 'repo_graph') return { nodes: [{ id: 'x.js#run' }] };
      if (stale) throw Error('stale');
      return { text: 'partial', truncated: true };
    },
  });
  t.after(async () => {
    await reader.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const args = { symbol: 'f', file: 'f.js', budgetMs: 2000 };
  const r = await reader.get(args);
  assert.deepEqual(r.status, { local: 'unavailable', graph: 'unavailable' });
  assert.deepEqual(r.callers, []);
  assert.deepEqual(r.candidates, ['x.js']);
  stale = false;
  assert.equal((await reader.get(args)).status.graph, 'partial');
});
