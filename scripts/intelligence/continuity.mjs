// Two real stdio processes, one machine. The fixture models arrival of synced
// revisions and fresh local review, not server-side propagation.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { setup, binding, helpers } from './fixture.mjs';
const first = 'Release on Friday except when operations is closed.';
const second = 'Release on Monday except when the change freeze is active.';
function connect(f, script) {
  const child = spawn(
    process.execPath,
    [script, '--project', f.cwd, '--profile', binding.profile, '--vault', binding.vault],
    { cwd: f.cwd, env: f.env, stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let serial = 0;
  async function call(method, params = {}, notify = false) {
    const id = notify ? undefined : ++serial;
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    if (notify) return;
    let timer;
    try {
      const line = await Promise.race([
        lines.next(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('No reply')), 3000);
        }),
      ]);
      const response = JSON.parse(line.value);
      assert.equal(response.id, id);
      return response;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    async start() {
      assert.ok((await call('tools/list')).error);
      await call('initialize', { protocolVersion: '2025-06-18' });
      await call('notifications/initialized', {}, true);
      assert.deepEqual(
        (await call('tools/list')).result.tools.map((t) => t.name),
        ['policy_search'],
      );
      assert.ok((await call('tools/call', { name: 'policy_search', arguments: { vault: 'wrong' } })).error);
    },
    async read(text) {
      const r = (await call('tools/call', { name: 'policy_search', arguments: {} })).result;
      assert.equal(r.isError, !text);
      if (text) assert.equal(JSON.parse(r.content[0].text)[0].content, text);
      else assert.doesNotMatch(JSON.stringify(r), /Release|Friday|Monday|freeze/);
    },
    async close() {
      if (child.exitCode === null) {
        const exit = once(child, 'exit');
        child.stdin.end();
        await exit;
      }
    },
  };
}
const times = [],
  cold = [],
  starts = [],
  count = 1000;
for (const helper of [helpers, join(helpers, '../../../../plugins/knowz/skills/knowz-auto/scripts')]) {
  const a = setup(first, 99999),
    b = setup(first, 99999);
  const x = connect(a, join(helper, 'reviewed-server.mjs')),
    y = connect(b, join(helper, 'reviewed-server.mjs'));
  try {
    await Promise.all([x.start(), y.start()]);
    a.approve();
    b.approve();
    for (const client of [x, y]) {
      const start = performance.now();
      await client.read(first);
      cold.push(performance.now() - start);
    }
    for (let i = 0; i < count / 2; i++) {
      const start = performance.now();
      await (i % 2 ? x : y).read(first);
      times.push(performance.now() - start);
    }
    for (let i = 0; i < 15; i++) {
      const start = performance.now();
      const fresh = connect(a, join(helper, 'reviewed-server.mjs'));
      try {
        await fresh.start();
        await fresh.read(first);
        starts.push(performance.now() - start);
      } finally {
        await fresh.close();
      }
    }
    a.db.prepare("UPDATE items SET content=? WHERE id='one'").run(second);
    await x.read(null);
    await y.read(first); // Explicitly demonstrate offline staleness.
    b.db.prepare("UPDATE items SET content=?,sync_state='new' WHERE id='one'").run(second);
    await y.read(null);
    b.db.exec("UPDATE items SET sync_state='synced' WHERE id='one'");
    await y.read(null);
    b.approve();
    a.approve();
    await Promise.all([x.read(second), y.read(second)]);
    a.cli('guidance.mjs', ['forget']);
    await x.read(null);
    await y.read(second);
  } finally {
    await Promise.all([x.close(), y.close()]);
    a.close();
    b.close();
  }
}
times.sort((a, b) => a - b);
starts.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      node: process.version,
      starts: starts.length,
      startupToReplyP95Ms: starts[Math.ceil(starts.length * 0.95) - 1],
      arch: process.arch,
      platform: process.platform,
      rows: 100000,
      clientsPerRun: 2,
      distributions: 2,
      coldAfterHandshakeMs: cold,
      n: times.length,
      medianMs: (times[499] + times[500]) / 2,
      p95Ms: times[949],
      p99Ms: times[989],
      maxMs: times.at(-1),
      verified: [
        'scope override refused',
        'stale before update',
        'changed withheld',
        'unsynced withheld',
        'new approval delivered',
        'forget scoped',
      ],
      hosted: false,
    },
    null,
    2,
  ),
);
