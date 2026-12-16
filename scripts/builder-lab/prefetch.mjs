// Research-only host for synthetic approved records. This is offline and does
// not perform a live permission check. Never point it at a production vault.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { localIndex } from '../../knowz/skills/knowz-auto/scripts/lookup.mjs';
import { digest } from './common.mjs';
import { vault } from './common.mjs';
if (!isMainThread) {
  const dir = workerData;
  parentPort.on('message', async ({ project, sha256 }) => {
    const start = performance.now();
    let db;
    try {
      const packet = await localIndex({ query: project, profile: 'experiment', vault });
      if (packet?.status !== 'ok' || packet.hits.length !== 4) throw Error('scope');
      db = new DatabaseSync(join(dir, 'local', 'experiment.db'), { readOnly: true });
      const select = db.prepare('SELECT content FROM items WHERE id=? AND vault_id=?');
      const text = packet.hits
        .map((h) => select.get(h.id, vault).content.trimEnd() + '\n')
        .sort()
        .join('');
      if (digest(text) !== sha256) throw Error('changed');
      parentPort.postMessage({
        text,
        sha256,
        hits: packet.hits.length,
        ms: +(performance.now() - start).toFixed(3),
      });
    } catch {
      parentPort.postMessage({ error: true });
    } finally {
      db?.close();
    }
  });
}
export function openReader(root) {
  const dir = join(root, 'store', 'session', '.knowz');
  const worker = new Worker(new URL(import.meta.url), {
    workerData: dir,
    env: { KNOWZ_CONFIG_DIR: dir },
    execArgv: [],
  });
  let busy = false;
  return {
    read(project, sha256) {
      if (busy) throw Error('Single reader is busy');
      busy = true;
      return new Promise((resolve, reject) => {
        const fail = () => {
          clearTimeout(timer);
          worker.terminate();
          reject(Error('Missing or changed evidence'));
        };
        const timer = setTimeout(fail, 3000);
        worker.once('error', fail);
        worker.once('message', (r) => {
          clearTimeout(timer);
          worker.off('error', fail);
          busy = false;
          if (r.error) fail();
          else resolve(r);
        });
        worker.postMessage({ project, sha256 });
      });
    },
    close: () => worker.terminate(),
  };
}
