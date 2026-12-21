import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('Secrets routes precede ordinary capture, delegation and offline fallback', () => {
  for (const path of [
    'knowz/skills/knowz/SKILL.md', 'knowz/skills/knowz-auto/SKILL.md',
    'knowz/agents/writer.md', 'knowz/agents/knowledge-worker.md',
    ...['auto', 'amend', 'save', 'flush'].map(action => 'plugins/knowz/skills/knowz-' + action + '/SKILL.md'),
  ]) {
    const start = read(path).split('\n## ')[0];
    assert.match(start, /knowz-secrets/, path);
    assert.match(start, /never queue/i, path);
  }
});

test('same private handoff contract on both surfaces without execution permissions or preview paths', () => {
  const variants = ['knowz', 'plugins/knowz'].map(dir => read(dir + '/skills/knowz-secrets/SKILL.md'));
  const body = text => text.slice(text.indexOf('# Knowz Secrets'));
  assert.equal(body(variants[0]), body(variants[1]));
  for (const skill of variants) {
    assert.doesNotMatch(skill, /allowed-tools|\/Users\/|--clipboard|--passphrase-file|pbpaste|mcp add|\.codex\//);
    for (const word of ['generate_personal_secret', 'deliver_personal_secret', 'Only me', 'clipboard', 'isolated', 'reference', 'never retry']) {
      assert.ok(skill.includes(word), word);
    }
  }
});

test('general CLI skills put private handoff before normal install and save instructions', () => {
  for (const dir of ['knowz', 'plugins/knowz']) {
    const skill = read(dir + '/skills/knowz-cli/SKILL.md');
    const guard = skill.split('\n## Step 1')[0];
    for (const text of ['encrypted Secrets', 'Never inspect the clipboard', 'separate terminal',
      'generate_personal_secret', 'deliver_personal_secret', '--reference-only', '--temp --ttl 30']) {
      assert.ok(guard.includes(text), dir + ' must cover ' + text + ' before setup');
    }
    assert.doesNotMatch(guard, /--clipboard|--passphrase-file|pbpaste|mcp add|allowed-tools/);
  }
});

test('managed licenses require an explicit profile and never override vault protection', () => {
  for (const dir of ['knowz', 'plugins/knowz']) {
    const skill = read(dir + '/skills/knowz-secrets/SKILL.md');
    assert.match(skill, /Open managed secrets/);
    assert.match(skill, /approved app/);
    assert.match(skill, /reference alone grants no access/);
    assert.match(skill, /Do not ask for a vault key/);
    assert.match(skill, /Knowz can decrypt/);
    assert.match(skill, /Never switch storage automatically/);
    assert.match(skill, /subcommand help/);
    for (const command of ['create', 'list', 'use', 'rotate']) {
      assert.match(skill, new RegExp('knowz secret ' + command + ' (?:REFERENCE )?--managed --profile PROFILE'));
    }
  }
});
