import test from 'node:test';
import assert from 'node:assert/strict';
import { cases, packet, writeProject } from './cases.mjs';
import { grade } from './judge.mjs';
import { verifiedText } from './tenant.mjs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
for (const c of cases) {
  test(c.key + ' exposes current decision to all agents and isolates changed rule', () => {
    const temp = mkdtempSync(join(tmpdir(), 'lab-fixture-'));
    try {
      for (const rev of [1, 2]) {
        writeProject(temp, c, rev);
        assert.equal(readFileSync(join(temp, 'docs/current.md'), 'utf8').trim(), c.rule(rev));
        assert.equal(c.core.length, 6);
        assert.equal(c.policy(rev).length, 3);
        assert.equal(c.compat.length, 2);
        assert.notDeepEqual(c.policy(rev), c.policy(3 - rev));
        assert.equal(packet(c, rev, 'guide'), c.rule(rev));
        assert(packet(c, rev, 'archive').includes(c.rule(rev)));
        assert.equal(packet(c, rev, 'repo'), '');
      }
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
  test(c.key + ' rejects stale records, missing scope, wrong targets and changed bodies', () => {
    const state = { items: { [c.key]: 'expected' }, vault: 'lab' };
    const row = { vaultId: 'lab', id: 'expected', content: c.rule(2) };
    assert.equal(verifiedText(row, c, 2, state), row.content);
    for (const delta of [
      { vaultId: undefined },
      { vaultId: 'other' },
      { id: 'alternate' },
      { content: c.rule(1) },
      { content: row.content + ' revised' },
    ]) {
      assert.throws(() => verifiedText({ ...row, ...delta }, c, 2, state));
    }
  });
}
test(
  'stale but functional implementation retains its engineering score',
  { skip: process.platform !== 'darwin' },
  () => {
    const c = cases[0];
    const source =
      'export function postage(c,z){if(!Number.isInteger(c)||c<0)throw new RangeError();return z==="international"?1800:z==="pickup"||c>=5000?0:600}';
    const before = grade(c, 1, source),
      after = grade(c, 2, source);
    assert.equal(before.current, '111');
    assert.equal(after.core, '111111');
    assert.equal(after.compat, '11');
    assert.notEqual(after.current, '111');
    assert.equal(after.other, '111');
  },
);

import { audit } from './audit.mjs';
import { arms } from './cases.mjs';

test('a complete report requires both agents in every arm and handoff direction', () => {
  const runs = [],
    handoffs = [];
  for (const task of cases.map((c) => c.key))
    for (const agent of ['claude', 'codex']) {
      for (const revision of [1, 2])
        for (const arm of arms) runs.push({ task, agent, revision, arm, modelMs: 1, cost: 0 });
      for (const mode of ['old', 'fresh', 'sqlite', 'hosted'])
        handoffs.push({
          task,
          agent,
          mode,
          from: agent === 'codex' ? 'claude' : 'codex',
          modelMs: 1,
          cost: 0,
        });
    }
  const report = audit(runs, handoffs);
  assert.equal(report.hosted.attempts, 30);
  assert.equal(report.hosted.verified, 0);
  assert.throws(() => audit(runs.slice(1), handoffs), /Missing/);
  assert.throws(() => audit([...runs, runs[0]], handoffs), /duplicate/);
  assert.throws(
    () => audit(runs, [{ ...handoffs[0], from: handoffs[0].agent }, ...handoffs.slice(1)]),
    /Missing/,
  );
  assert.throws(() =>
    audit(runs, [{ ...handoffs[0], delivered: true, digest: 'wrong' }, ...handoffs.slice(1)]),
  );
});
