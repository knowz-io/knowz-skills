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

test('Codex and Claude get the same optional project reporting guide', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  function section(path) {
    const blocks = read(path).match(/<!-- knowz:parallel-work -->[\s\S]*?<!-- \/knowz:parallel-work -->/g);
    assert.equal(blocks?.length, 1, path);
    return blocks[0];
  }
  const guide = section('AGENTS.md');
  assert.equal(section('CLAUDE.md'), guide);
  for (const part of ['explicit permission', 'KNOWZ_SESSION_VAULT', 'KNOWZ_SESSION_ITEM',
    'KNOWZ_SESSION_RUN', 'runId', 'knowz report start', 'knowz report progress',
    'knowz report blocked', 'knowz report ping', 'knowz report done',
    'parallel.runs', 'parallel.partial', 'sequence', 'before merging']) {
    assert.ok(guide.includes(part), part);
  }
  assert.doesNotMatch(guide, /[a-f0-9]{8}-[a-f0-9]{4}-|--profile |--run [a-f0-9]/i);
  for (const root of ['knowz', 'plugins/knowz', 'antigravity/knowz']) {
    assert.equal(section(root + '/skills/knowz-session/SKILL.md'), guide, root);
    const setup = root === 'knowz' ? 'knowz' : 'knowz-setup';
    assert.match(read(root + '/skills/' + setup + '/SKILL.md'), /knowz-session.*AGENTS\.md.*CLAUDE\.md/);
  }
});
