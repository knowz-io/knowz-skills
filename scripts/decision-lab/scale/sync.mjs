import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, constants, existsSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { cases } from '../cases.mjs';
import { registry, dir, decision, check, publish, pull, local } from './store.mjs';
const file = join(dir, 'sync.json');
if (process.argv[2] === 'refresh') {
  console.log(JSON.stringify(pull('dense')));
} else {
  const save = () => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  const data = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
  const docker = (...args) =>
    execFileSync('docker', args, { timeout: 45000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const id = 'decision-reader-' + randomUUID();
  const cli = (...args) => docker('exec', id, '/app/node_modules/.bin/knowz', ...args);
  const reg = registry();
  const snapshot = (db) => {
    const src = join(dir, db + '.sqlite');
    assert(!existsSync(src + '-wal') || statSync(src + '-wal').size === 0);
    docker('cp', src, id + ':/tmp/' + db + '.sqlite');
  };
  function probe(db, v) {
    const start = performance.now();
    const results = [];
    for (const c of cases) {
      const flags = ['--vault', reg.vault, '--json', '--db', '/tmp/' + db + '.sqlite'];
      const hits = JSON.parse(cli('local', 'search', c.topic, '--mode', 'fts', ...flags));
      assert(hits.every((h) => h.vaultId === reg.vault));
      const rank = hits.findIndex((h) => h.id === reg.items[c.key]) + 1;
      assert(rank);
      const row = JSON.parse(cli('local', 'show', reg.items[c.key], '--content', ...flags));
      assert(
        row.id === reg.items[c.key] && row.vaultId === reg.vault && row.content.trim() === decision(c, v),
      );
      results.push({ task: c.key, rank, revision: v });
    }
    return { results, ms: Math.round(performance.now() - start) };
  }
  assert(!data.after);
  if (!existsSync(join(dir, 'stale.sqlite'))) {
    check('replica', 1);
    check('dense', 1);
    assert(!existsSync(join(dir, 'dense.sqlite-wal')));
    copyFileSync(join(dir, 'dense.sqlite'), join(dir, 'stale.sqlite'), constants.COPYFILE_EXCL);
  }
  check('stale', 1);
  docker(
    'run',
    '--rm',
    '-d',
    '--network',
    'none',
    '--name',
    id,
    '--mount',
    'type=bind,src=' + join(dir, 'linux') + ',dst=/app,readonly',
    'node:22-slim',
    'sleep',
    '600',
  );
  try {
    data.reader = cli('--version').trim();
    snapshot('stale');
    data.before = probe('stale', 1);
    save();
    if (reg.revision === 1) publish(2);
    data.lagging = probe('stale', 1);
    save();
    const start = performance.now();
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'refresh'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let out = '';
    child.stdout.on('data', (b) => (out += b));
    const done = new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', (code) =>
        code ? reject(Error('background pull failed')) : resolve(JSON.parse(out)),
      );
    });
    const during = local('dense', reg.vault, 'local', 'search', 'Plover', '--mode', 'fts');
    assert(during.every((x) => x.vaultId === reg.vault));
    data.concurrentRead = {
      ms: Math.round(performance.now() - start),
      rev: during.find((x) => x.id === reg.items.parcel)?.snippet.match(/rev (\d+)/)?.[1],
    };
    data.background = await done;
    data.wallMs = Math.round(performance.now() - start);
    save();
    check('dense', 2);
    data.replica = pull('replica');
    check('replica', 2);
    data.info = local('dense', reg.vault, 'local', 'info');
    assert.equal(data.info.itemCount, 2104);
    const transfer = performance.now();
    snapshot('dense');
    data.copyMs = Math.round(performance.now() - transfer);
    data.after = probe('dense', 2);
    save();
    console.log(JSON.stringify(data));
  } finally {
    docker('stop', '-t', '1', id);
  }
}
