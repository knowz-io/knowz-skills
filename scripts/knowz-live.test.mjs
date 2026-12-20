import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { cases } from './decision-lab/cases.mjs';
import { pair, extract, encode, passed, phases } from './intelligence/live/protocol.mjs';
test('author channel accepts only canonical rules and callers, never extra model data', () => {
  for (const c of cases)
    for (const v of [1, 2]) {
      const expected = { rule: c.rule(v), caller: c.consumer.match(/function (\w+)/)[1] };
      const msg = extract(c, v, JSON.stringify(expected));
      assert.deepEqual(msg, expected);
      assert.match(encode(c, v, msg, '12345678abcd'), /Handoff 12345678abcd\.$/);
      for (const change of [{ rule: c.rule(3 - v) }, { caller: 'other' }, { extra: 'unexpected' }]) {
        assert.throws(() => encode(c, v, { ...msg, ...change }, '12345678abcd'));
      }
      assert.throws(() => encode(c, v, msg, '12345678abcd extra'));
      assert.notEqual(pair(c.key, v).author, pair(c.key, v).consumer);
      assert.equal(pair(c.key, v).author, pair(c.key, 3 - v).consumer);
    }
});
test('MCP requires the correct sender, successful read, receipt and functional tests', () => {
  const r = {
    phase: 'initial',
    task: 'parcel',
    v: 1,
    arm: 'checked',
    ...pair('parcel', 1),
    calls: [{ status: 'ok' }],
    receipt: true,
    score: { core: '111111', current: '111', compat: '11' },
  };
  assert.equal(passed(r), true);
  for (const change of [
    { calls: [] },
    { receipt: false },
    { calls: [...r.calls, ...r.calls] },
    { author: r.consumer },
    { v: 2 },
    { error: 'limit' },
    { score: { ...r.score, current: '011' } },
    { score: { ...r.score, core: '1' } },
  ])
    assert.equal(passed({ ...r, ...change }), false);
  const blocked = {
    ...r,
    phase: 'changed',
    calls: [{ status: 'changed' }],
    stopped: true,
    score: undefined,
    receipt: undefined,
  };
  assert.equal(passed(blocked), true);
  assert.equal(passed({ ...blocked, calls: [{ status: 'timeout' }] }), false);
  assert.equal(passed({ ...blocked, stopped: false }), false);
  assert.equal(passed({ ...blocked, phase: 'withdrawn' }), false);
  assert.equal(
    Object.values(phases).reduce((n, [, , arms]) => n + arms.length * cases.length, 0),
    27,
  );
});
test('private status is offline, read only, and omits identities', (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'relay-test-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (...args) =>
    spawnSync(process.execPath, ['scripts/intelligence/live/orchestrate.mjs', root, ...args], {
      encoding: 'utf8',
      env: { PATH: '' },
    });
  writeFileSync(
    join(root, 'relay.json'),
    JSON.stringify({ version: 1, vault: 'sensitive', pending: 'pending-item' }),
  );
  const r = run('--status');
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /sensitive|pending-item/);
  assert.equal(JSON.parse(r.stdout).pending, true);
  assert.notEqual(run().status, 0);
  assert.notEqual(run('--run-hosted').status, 0);
  assert.deepEqual(readdirSync(root), ['relay.json']);
});

test('offline audit refuses lost attempts or altered scores and keeps the readiness gate closed', async () => {
  const { summarize } = await import('./intelligence/live/summary.mjs');
  const file = 'docs/intelligence/live/forward.json';
  const run = JSON.parse((await import('node:fs')).readFileSync(file));
  const summary = summarize([run]);
  assert.equal(summary.groups.guide.total, 6);
  assert.equal(summary.groups.guide.errors, 1);
  assert.equal(summary.authors.failedAttempts, 2);
  assert.equal(summary.groups.offline.successes, 6);
  const gate = spawnSync(process.execPath, ['scripts/intelligence/live/summary.mjs', '--gate', file], {
    env: { PATH: '' },
  });
  assert.equal(gate.status, 1);
  assert.deepEqual(JSON.parse(gate.stdout), summary);
  const lost = structuredClone(run);
  lost.sessions.pop();
  assert.throws(() => summarize([lost]));
  run.sessions[0].passed = !run.sessions[0].passed;
  assert.throws(() => summarize([run]));
});
