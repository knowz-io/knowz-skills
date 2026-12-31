import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('all skill distributions keep session reporting opt-in and out of knowledge capture', () => {
  const bodies = ['knowz', 'plugins/knowz', 'antigravity/knowz'].map(root =>
    readFileSync(new URL('../' + root + '/skills/knowz-session/SKILL.md', import.meta.url), 'utf8')
      .split('# Knowz agent sessions')[1]);
  for (const body of bodies) {
    assert.equal(body, bodies[0]);
    for (const rule of ['knowz brief', '--owner-vault', '--task-only', 'knowz resume',
      'explicit reporting permission', 'KNOWZ_SESSION_RUN', 'knowz report start', 'knowz report ping',
      '--expected-sequence', 'never queue', 'knowz-secrets', 'JSON Lines', 'knowz resume --changes', '--since', 'unchanged', 'only after processing',
      'separate checkpoint', 'before a dependent edit', 'accept, decline or defer', 'never execution authority',
      'parallel.runs', 'KNOWZ_SESSION_RELATED', 'parallel.partial', 'do not resend',
      'feature audience', 'same account', 'report history --run']) {
      assert.ok(body.includes(rule), rule);
    }
    assert.doesNotMatch(body, /knowz knowledge (?:create|update)|knowz save/);
  }
});
