import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { verifiedText } from './tenant.mjs';
import { caller } from './graph.mjs';
import { cases } from './cases.mjs';
function cli(base, vault, ...args) {
  const env = {
    PATH: process.env.PATH,
    HOME: base,
    KNOWZ_CONFIG_DIR: join(base, '.knowz'),
    KNOWZ_FORCE_FILE_KEYSTORE: '1',
  };
  return JSON.parse(
    execFileSync('knowz', [...args, '--vault', vault, '--profile', 'study', '--json'], {
      env,
      cwd: base,
      timeout: 15000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  );
}
export function seed(root, v) {
  const base = join(root, 'sqlite-' + v);
  mkdirSync(base, { mode: 0o700 });
  const state = { vault: randomUUID(), items: {} };
  const put = (key, text, vault = state.vault) => {
    const path = key + '.md';
    writeFileSync(join(base, path), text);
    return cli(base, vault, 'ingest', 'add', path)[0].id;
  };
  const other = randomUUID();
  for (const c of cases) {
    put(c.topic + '-retired', 'Withdrawn: ' + c.rule(3 - v));
    put(c.topic + '-other', 'Other team. ' + c.rule(v), other);
    state.items[c.key] = put(c.topic + '-active', c.rule(v));
  }
  writeFileSync(join(base, 'state.json'), JSON.stringify(state));
}
export function read(root, c, v, graph = false) {
  const start = performance.now();
  const base = join(root, 'sqlite-' + v);
  const state = JSON.parse(readFileSync(join(base, 'state.json')));
  const meta = { delivered: false, graph: false };
  let text = '';
  try {
    const hits = cli(base, state.vault, 'local', 'search', c.topic, '--driver', 'sqlite', '--mode', 'fts');
    meta.searchMs = Math.round(performance.now() - start);
    if (hits.some((x) => x.vaultId !== state.vault)) throw Error('Scope mismatch');
    const rank = hits.findIndex((x) => x.id === state.items[c.key]);
    if (rank < 0) throw Error('No scoped decision');
    meta.rank = rank + 1;
    const item = cli(base, state.vault, 'local', 'show', hits[rank].id, '--content');
    text = verifiedText(item, c, v, state);
    meta.delivered = true;
    meta.digest = createHash('sha256').update(text).digest('hex');
    if (graph) {
      text += '\n' + caller(root, c, v);
      meta.graph = true;
    }
  } catch (e) {
    meta.lookupError = e.message.split('\n')[0].slice(0, 60);
  }
  meta.lookupMs = Math.round(performance.now() - start);
  return { text, meta };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const v of [1, 2]) {
    seed(process.argv[2], v);
    for (const c of cases) {
      const { meta } = read(process.argv[2], c, v, true);
      console.log(c.key, v, meta.delivered, meta.graph, meta.rank, meta.lookupMs, meta.lookupError ?? '');
      if (!meta.graph) process.exitCode = 1;
    }
  }
}
