import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { readApproved } from './fast.mjs';
import { dir, registry, decision } from './store.mjs';
import { cases } from '../cases.mjs';
const file = join(dir, 'dense.sqlite');
const approved = JSON.parse(readFileSync(join(dir, 'approved.json')));
const reg = registry();
if (isMainThread) {
  const rounds = [];
  for (const threads of [1, 4, 8]) {
    const gate = new SharedArrayBuffer(4);
    const workers = Array.from(
      { length: threads },
      (_, offset) => new Worker(new URL(import.meta.url), { workerData: { gate, offset } }),
    );
    const once = (w) =>
      new Promise((resolve, reject) => {
        w.once('message', resolve);
        w.once('error', reject);
      });
    await Promise.all(workers.map(once));
    const jobs = workers.map(once);
    const start = performance.now();
    const signal = new Int32Array(gate);
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
    const attempts = (await Promise.all(jobs)).flat();
    rounds.push({ threads, wallMs: Number((performance.now() - start).toFixed(3)), attempts });
    console.log(threads, attempts.length, 'misses', attempts.filter((r) => !r.ok).length);
  }
  const stale = cases.map((c) => !!readApproved(join(dir, 'stale.sqlite'), reg, approved, c.key));
  writeFileSync(join(dir, 'load.json'), JSON.stringify({ rounds, stale }) + '\n', { flag: 'wx' });
} else {
  const rows = [];
  parentPort.postMessage('ready');
  Atomics.wait(new Int32Array(workerData.gate), 0, 0, 10000);
  for (let i = 0; i < 60; i++) {
    const c = cases[(i + workerData.offset) % 3];
    const start = performance.now();
    const row = readApproved(file, reg, approved, c.key);
    rows.push({
      ms: Number((performance.now() - start).toFixed(3)),
      ok: row?.content.trim() === decision(c, 2),
    });
  }
  parentPort.postMessage(rows);
}
