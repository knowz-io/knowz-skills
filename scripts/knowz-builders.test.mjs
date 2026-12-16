import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matrix, documents } from './builder-lab/setup.mjs';
import { tasks, modes, prompt } from './builder-lab/tasks.mjs';
import { checks } from './builder-lab/checks.mjs';
import { digest } from './builder-lab/common.mjs';
test('Each independent Sol participant sees one condition and one solution per task', () => {
  assert.equal(matrix.length, 9);
  for (const participant of ['one', 'two', 'three']) {
    const assignments = matrix.filter((r) => r.folder === participant);
    assert.deepEqual(
      assignments.map((r) => r.task),
      tasks.map((t) => t.id),
    );
    assert.deepEqual(assignments.map((r) => r.mode).sort(), [...modes].sort());
  }
});
test('Builder suite separates public and organization checks for all three tasks', () => {
  for (const t of tasks) {
    const rows = checks(t.id, {});
    assert.equal(rows.filter((r) => r.group === 'ticket').length, 9);
    assert.equal(rows.filter((r) => r.group === 'project').length, 5);
    assert.equal(new Set(rows.map((r) => r.name)).size, 14);
    assert.ok(rows.every((r) => !r.pass));
    assert.equal(new Set(modes.map((mode) => prompt(t, mode).split('\n')[0])).size, 1);
  }
});
test('Study retains failed deliveries and compares identical prefetched guidance', () => {
  const log = JSON.parse(readFileSync(new URL('../docs/knowz-builders/log.json', import.meta.url)));
  assert.equal(log.rows.length, 36);
  for (const t of tasks)
    for (const round of [0, 1, 2, 3]) {
      const cells = log.rows.filter((r) => r.round === round && r.task === t.id);
      assert.deepEqual(
        cells.map((r) => r.mode),
        modes,
      );
      const [native, handbook, knowz] = cells;
      const hash = digest(documents(t).join(''));
      if (round === 3) {
        assert.equal(handbook.promptHash, knowz.promptHash);
        assert.equal(knowz.prefetch.sha256, hash);
        assert.equal(handbook.prefetch.sha256, hash);
        assert.notEqual(native.promptHash, handbook.promptHash);
      } else if (round === 1) assert.equal(knowz.reads.length, 0);
      else assert.equal(knowz.reads[0].sha256, hash);
    }
});
