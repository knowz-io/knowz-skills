import { spawnSync } from 'node:child_process';
import { realpathSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { checks } from './checks.mjs';
import { digest } from './common.mjs';

// The judge supplies its own smoke tests and CLI to each temporary directory.
// Run generated code without network, writes, subprocesses or project access.
export function grade(t, source) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'builder-score-')));
  try {
    if (process.platform !== 'darwin') throw Error('Requires macOS sandbox-exec');
    writeFileSync(join(cwd, 'app.mjs'), source);
    writeFileSync(join(cwd, 'cli.mjs'), t.example);
    const profile =
      '(version 1)(allow default)(deny network*)(deny file-write*)(deny process-fork)(deny file-read* (subpath ' +
      JSON.stringify(homedir()) +
      '))';
    function run(args, input = '') {
      const r = spawnSync(
        '/usr/bin/sandbox-exec',
        [
          '-p',
          profile,
          process.execPath,
          '--permission',
          '--allow-fs-read=' + cwd,
          '--no-warnings',
          '--max-old-space-size=64',
          ...args,
        ],
        { env: { TZ: 'UTC' }, cwd, input, timeout: 4000, maxBuffer: 64000, encoding: 'utf8' },
      );
      if (r.error || r.status !== 0)
        throw Error('Sandbox failure ' + (r.error?.code ?? '') + ' ' + r.stderr.slice(-500));
      return r.stdout.trim();
    }
    const header = "import assert from 'node:assert/strict';import * as app from './app.mjs';";
    const evaluate = (src) => run(['--input-type=module', '-e', header + src]);
    const results = JSON.parse(
      evaluate('console.log(JSON.stringify((' + checks.toString() + ')(' + JSON.stringify(t.id) + ',app)))'),
    );
    let smoke = true;
    try {
      evaluate(t.smoke);
    } catch {
      smoke = false;
    }
    let cli = false;
    try {
      if (t.id === 'build') cli = run(['cli.mjs', '-w'], 'a b c\n') === '3';
      if (t.id === 'enhance')
        cli =
          JSON.parse(
            run(['cli.mjs', 'list', '--overdue'], '[{"id":9,"due":"2000-01-01","status":"todo"}]'),
          )[0].id === 9;
      if (t.id === 'fix') cli = run(['cli.mjs', '79927398713']) === 'true';
    } catch {}
    const passes = (g) => results.filter((r) => r.group === g && r.pass).length;
    return {
      sha256: digest(source),
      smoke,
      cli,
      ticket: passes('ticket'),
      project: passes('project'),
      full: smoke && cli && results.every((r) => r.pass),
      failures: results.filter((r) => !r.pass).map((r) => r.name),
    };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
