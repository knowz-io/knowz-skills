import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cases, writeProject } from './cases.mjs';
const localEnv = (base) => ({
  PATH: process.env.PATH,
  HOME: base,
  USERPROFILE: base,
  KNOWZ_CONFIG_DIR: join(base, '.knowz'),
  KNOWZ_FORCE_FILE_KEYSTORE: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  NODE_NO_WARNINGS: '1',
});
const git = (cwd, env, ...args) =>
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Experiment',
      '-c',
      'user.email=lab@example.invalid',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    { env, cwd, encoding: 'utf8', timeout: 10000 },
  ).trim();
import { pathToFileURL } from 'node:url';
export function index(root, c, v) {
  const base = join(root, 'graphs', c.key),
    cwd = join(base, 'source'),
    env = localEnv(base);
  const cli = (...args) =>
    JSON.parse(
      execFileSync('knowz', [...args, '--json'], {
        env,
        cwd,
        encoding: 'utf8',
        timeout: 40000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
  writeProject(cwd, c, v);
  if (!existsSync(join(cwd, '.git'))) {
    git(cwd, env, 'init', '-q', '-b', 'main');
    writeFileSync(join(cwd, '.gitignore'), '.knowz/\n');
  }
  git(cwd, env, 'add', '.');
  if (git(cwd, env, 'status', '--porcelain')) git(cwd, env, 'commit', '-qm', 'Rule revision ' + v);
  if (!existsSync(join(cwd, '.knowz/repo.json'))) cli('repo', 'setup', '--offline');
  const report = cli('repo', 'index');
  const result = cli('repo', 'graph', '--neighborhood', c.fn);
  return { report, result, commit: git(cwd, env, 'rev-parse', 'HEAD') };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [root, v] = process.argv.slice(2);
  for (const c of cases) {
    const data = index(root, c, Number(v));
    writeFileSync(join(root, 'graphs', c.key, 'graph-' + v + '.json'), JSON.stringify(data, null, 2));
    console.log(c.key, data.report.filesIndexed, data.report.filesSkipped, Object.keys(data.result));
  }
}
import { createHash } from 'node:crypto';
import { consumer } from './cases.mjs';
export function caller(root, c, v) {
  const data = JSON.parse(readFileSync(join(root, 'graphs', c.key, 'graph-' + v + '.json')));
  const edge = data.result.edges.find(
    (e) => e.kind === 'calls' && e.toId === 'app.js#' + c.fn && e.sourceFile === 'client.js',
  );
  if (!edge || edge.resolutionReason !== 'import-binding') throw Error('Caller resolution failed');
  const source = consumer(c) + '\n';
  if (!data.result.nodes.some((n) => n.id === edge.fromId && n.kind === 'function'))
    throw Error('Missing caller node');
  if (createHash('sha256').update(source).digest('hex') !== edge.sourceContentHash)
    throw Error('Stale caller');
  return 'Verified caller from client.js:\n' + source;
}
