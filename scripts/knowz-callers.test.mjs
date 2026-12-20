import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, writeFileSync, rmSync, symlinkSync, linkSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { discover } from '../knowz/skills/knowz-auto/scripts/callers.mjs';

const helper = resolve('knowz/skills/knowz-auto/scripts/callers.mjs');
const requiresParser = {
  skip: ['0.5.20', '0.5.19'].some((version) =>
    existsSync(join(homedir(), '.knowz', 'cli', version, 'node_modules/web-tree-sitter/tree-sitter.js')),
  )
    ? false
    : 'requires pinned Knowz CLI parser assets',
};
function fixture(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'agent-callers-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
  return dir;
}
test('path restrictions fail before parser startup, no sensitive path or content leaves the process', async (t) => {
  const root = fixture(t, {
    'a.js': 'export function go(){}',
    'secret.js': 'export function privateData(){}',
  });
  const invalid = [
    '/absolute.js',
    '../hidden.js',
    './a.js',
    'private\\x.js',
    '.secret.js',
    'x.json',
    'node_modules/x.js',
    'a.js',
  ];
  if (process.platform !== 'win32') {
    symlinkSync('secret.js', join(root, 'linked.js'));
    linkSync(join(root, 'secret.js'), join(root, 'copy.js'));
    invalid.push('linked.js', 'copy.js');
  }
  for (const bad of invalid) assert.equal((await discover(root, 'a.js', 'go', [bad])).status, 'invalid');
  const cli = spawnSync(process.execPath, [helper, '../secret.js', 'go'], { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 1);
  assert.deepEqual(JSON.parse(cli.stdout), { status: 'invalid', callers: [], dependencies: [] });
  assert.equal(cli.stderr, '');
});
test('absent parser is unavailable, never executes the project', (t) => {
  const root = fixture(t, { 'a.js': "throw Error('private source');export function fn(){}" });
  const cli = spawnSync(process.execPath, [helper, 'a.js', 'fn'], {
    cwd: root,
    encoding: 'utf8',
    env: { HOME: root, USERPROFILE: root },
  });
  assert.equal(cli.status, 1);
  assert.equal(JSON.parse(cli.stdout).status, 'unavailable');
  assert.equal(cli.stderr, '');
});
test(
  'typed re-exports, default, shadowing, type imports, syntax, and namespace calls',
  requiresParser,
  async (t) => {
    const files = {
      'core.ts': 'export function pay(x:number){return x;} export default pay;',
      'barrel.ts': "export { pay as debit } from './core.js'",
      'wrapper.ts': "export * from './barrel'",
      'app.tsx': "import * as service from './wrapper';\nconst app = <h1>{service.debit(0)}</h1>",
      'client.ts':
        "import {debit as run} from './wrapper';\nrun(1);\nfunction fake(run:Function){ run(); }\n// run(3)\nconst ignored='run(4)';",
      'other.mjs': "import a from './core.ts';\na(5);",
      'types.ts': "import type { pay } from './core'; pay(4)",
      'noncaller.js':
        "import {pay} from './core.ts'; function x(){const pay=()=>{}; pay(0)}; const str='private-sample';",
      'external.ts': "import {pay} from 'package'; pay()",
    };
    const root = fixture(t, files);
    const read = (expected) => discover(root, 'core.ts', 'pay', Object.keys(files).slice(1), expected);
    const a = await read();
    assert.equal(a.status, 'ok');
    assert.ok(a.dependencies.some((e) => e.file === 'barrel.ts' && e.to === 'core.ts'));
    assert.deepEqual(a.callers, [
      { file: 'app.tsx', line: 2 },
      { file: 'client.ts', line: 2 },
      { file: 'other.mjs', line: 2 },
    ]);
    assert.ok(!JSON.stringify(a).includes('private-sample'));
    assert.equal((await read(a.snapshot)).status, 'ok');
    writeFileSync(join(root, 'barrel.ts'), "export { pay as changed } from './core.js'");
    const stale = await read(a.snapshot);
    assert.equal(stale.status, 'stale');
    assert.deepEqual(stale.callers, []);
    assert.deepEqual((await read()).callers, [{ file: 'other.mjs', line: 2 }]);
  },
);
test('truncated responses flag incomplete results, stale files do not leak', requiresParser, async (t) => {
  const root = fixture(t, {
    'f.js': 'export function work(){}',
    'app.js': "import {work} from './f.js';\n" + 'work();\n'.repeat(65),
  });
  const result = await discover(root, 'f.js', 'work', ['app.js']);
  assert.equal(result.status, 'partial');
  assert.equal(result.callers.length, 64);
  const cli = spawnSync(process.execPath, [helper, '--snapshot', result.snapshot, 'f.js', 'work', 'app.js'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(cli.status, 0);
  assert.deepEqual(JSON.parse(cli.stdout), result);
});
test('cycles, ambiguous star exports and invalid syntax never invent a caller', requiresParser, async (t) => {
  const files = {
    'one.js': 'export function fn(){}',
    'two.js': 'export function fn(){}',
    'amb.js': "export * from './one.js';export * from './two.js';",
    'cyc.js': "export * from './loop.js'",
    'loop.js': "export * from './cyc.js'",
    'app.js': "import {fn} from './amb.js'; import {fn as f} from './cyc.js'; fn();f()",
    'broken.js': 'function (',
  };
  const result = await discover(fixture(t, files), 'one.js', 'fn', Object.keys(files).slice(1));
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.callers, []);
});
test(
  'real repository caller oracle from manually inspected decision lab imports and call sites',
  requiresParser,
  async () => {
    const names =
      'agents batch cases check-handoff graph handoff hosted judge lab.test offline replay tenant'.split(' ');
    const truth = [
      ['cases', 'consumer', ['graph', 'judge']],
      ['cases', 'writeProject', ['agents', 'graph', 'handoff', 'lab.test']],
      ['cases', 'packet', ['agents', 'lab.test']],
      ['agents', 'attempt', ['batch']],
      ['agents', 'invoke', ['handoff']],
      ['graph', 'caller', ['hosted', 'offline', 'tenant']],
      ['judge', 'grade', ['agents', 'check-handoff', 'handoff', 'lab.test', 'replay']],
    ];
    for (const [target, symbol, callers] of truth) {
      const result = await discover(
        resolve('scripts/decision-lab'),
        target + '.mjs',
        symbol,
        names.filter((n) => n !== target).map((n) => n + '.mjs'),
      );
      assert.equal(result.status, 'ok');
      assert.deepEqual(
        [...new Set(result.callers.map((hit) => hit.file))],
        callers.map((n) => n + '.mjs'),
      );
    }
  },
);
