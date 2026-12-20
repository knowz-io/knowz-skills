// Reproducible replay of reviewed candidate patches. Never execute new model output here.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('../../../', import.meta.url));
const trials = readFileSync(join(base, 'docs/intelligence/history/trials.jsonl'), 'utf8');
assert.equal(
  createHash('sha256').update(trials).digest('hex'),
  'fbf586c592397e081049c23182cc9d358a3cdd85e97c90dbe9f067fd7d44f46c',
  'Unreviewed trial data',
);
const attempts = trials
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x));
const cases = {
  startup: {
    repo: process.env.OBSIDIAN_REPO || resolve(base, '../obsidian-knowz-sync'),
    fix: 'bfc7ce85092c195d3a7c1dee43d6ddd44ccf47d7',
    src: 'src/main.ts',
    tests: 'tests/main.test.ts',
    patch: (source, code) =>
      source.replace(
        /(this\.registerVaultWatchers\(\);\s+)this\.startPullDetection\(\);[\s\S]*?await this\.runFullSync\(\);/,
        '$1' + code,
      ),
  },
  installer: {
    repo: process.env.KNOWZ_REPO || resolve(base, '../knowz'),
    fix: '1ba58e409c0e59c153e5ec33859d725c2996b51a',
    src: 'bin/knowz-mcp.mjs',
    patch: (source, code) =>
      source.replace(
        "files.set(headers[i].filepath, { content: fence.content, lang: 'markdown' }",
        'files.set(headers[i].filepath, { content: ' + code + ", lang: 'markdown' }",
      ),
  },
  retention: {
    repo: base,
    fix: 'b3031b309cb88fd6af55f099848e010ce19630b7',
    src: 'knowz/skills/knowz-auto/scripts/guidance.mjs',
    tests: 'scripts/knowz-decisions.test.mjs',
  },
};

function run(task, c) {
  const git = (...args) => execFileSync('git', ['-C', c.repo, ...args], { maxBuffer: 64 << 20 });
  const parent = git('rev-parse', c.fix + '^')
    .toString()
    .trim();
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'historical-repair-')));
  try {
    const cwd = join(root, 'source'),
      home = join(root, 'home');
    mkdirSync(cwd);
    mkdirSync(home);
    execFileSync('tar', ['xf', '-', '-C', cwd], { input: git('archive', parent) });
    const env = {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      TMPDIR: root,
      NODE_NO_WARNINGS: '1',
      CI: '1',
    };
    const opts = { cwd, env, timeout: 90000, encoding: 'utf8' };
    if (c.tests) writeFileSync(join(cwd, c.tests), git('show', c.fix + ':' + c.tests));
    if (task === 'startup')
      execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline'], opts);

    function test(args) {
      const r = spawnSync(process.execPath, args, opts);
      if (r.error) throw r.error;
      assert.ok([0, 1].includes(r.status), r.stderr);
      return r;
    }
    function nodeSuite(...args) {
      const r = test(['--test', '--test-reporter=tap', ...args]);
      const pass = Number(r.stdout.match(/^# pass (\d+)/m)?.[1]);
      const fail = Number(r.stdout.match(/^# fail (\d+)/m)?.[1]);
      assert.ok(pass + fail > 0, r.stdout + r.stderr);
      assert.equal(r.status, Number(fail > 0));
      if (fail) {
        const titles = [...r.stdout.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]);
        assert.deepEqual(titles, [
          'a live-only project can explicitly initialize its first local directory',
          'a valid offline approval from 0.16 can refresh only the original store',
        ]);
      }
      return { pass, fail };
    }
    function grade() {
      if (task === 'startup') {
        const r = test([
          'node_modules/vitest/vitest.mjs',
          'run',
          c.tests,
          '--maxWorkers=1',
          '--minWorkers=1',
          '--reporter=json',
        ]);
        assert.ok(r.stdout.includes('numPassedTests'), r.stderr + r.stdout);
        const d = JSON.parse(r.stdout);
        assert.equal(d.numTotalTests, 11);
        const failures = d.testResults
          .flatMap((s) => s.assertionResults)
          .filter((t) => t.status === 'failed')
          .map((t) => t.title);
        if (failures.length)
          assert.deepEqual(failures, ['does not start a quiet pull that blocks the startup full sync']);
        assert.equal(d.numPassedTests + failures.length, 11);
        assert.equal(r.status, Number(failures.length > 0));
        return { pass: d.numPassedTests, fail: failures.length };
      }
      if (task === 'retention') {
        const d = nodeSuite(
          '--test-name-pattern=live-only project|refresh requires|valid offline approval',
          c.tests,
        );
        assert.equal(d.pass + d.fail, 3);
        return d;
      }
      const controls = nodeSuite('.github/test-project-setup.mjs');
      assert.deepEqual(controls, { pass: 4, fail: 0 });
      const project = mkdtempSync(join(root, 'target-'));
      execFileSync(
        process.execPath,
        [join(cwd, c.src), 'install', '--platforms', 'codex', '--target', project, '--force'],
        { ...opts, cwd: project, input: '3\n' },
      );
      const version = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).version;
      const doc = readFileSync(join(cwd, 'platform_adapters.md'), 'utf8').replaceAll('vX.Y.Z', 'v' + version);
      const headers = [...doc.matchAll(/^#### (\.agents\/skills\/[a-z-]+\/SKILL\.md)\n\n```markdown\n/gm)];
      assert.equal(headers.length, 11);
      let exact = 0;
      for (const [index, match] of headers.entries()) {
        const bytes = readFileSync(join(project, match[1]), 'utf8');
        const start = match.index + match[0].length;
        const boundary = headers[index + 1]?.index ?? doc.indexOf('---\n## Google Gemini CLI', start);
        const end = doc.lastIndexOf('\n```\n', boundary);
        assert.ok(end > start);
        const expected = doc.slice(start, end + 1);
        if (bytes === expected) exact++;
        else assert.equal(bytes + '\n', expected, 'unexpected skill bytes in ' + match[1]);
      }
      return { pass: controls.pass + Number(exact === 11), fail: Number(exact !== 11), exactSkills: exact };
    }
    const path = join(cwd, c.src);
    const old = readFileSync(path, 'utf8');
    const before = grade();
    assert.equal(before.fail, task === 'retention' ? 2 : 1);
    if (task === 'installer') assert.equal(before.exactSkills, 0);
    writeFileSync(path, git('show', c.fix + ':' + c.src));
    const after = grade();
    assert.equal(after.fail, 0);
    const repairs = attempts
      .filter((x) => x.task === task)
      .map(({ agent, arm, code }) => {
        const src = c.patch(old, code);
        assert.notEqual(src, old);
        writeFileSync(path, src);
        return { agent, arm, ...grade() };
      });
    return { task, parent, fix: c.fix, before, after, repairs };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const results = Object.entries(cases).map(([task, c]) => run(task, c));
console.log(JSON.stringify(results, null, 2));
