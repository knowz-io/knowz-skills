import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('Secrets routes precede ordinary capture, delegation and offline fallback', () => {
  for (const path of [
    'knowz/skills/knowz/SKILL.md', 'knowz/skills/knowz-auto/SKILL.md',
    'knowz/agents/reader.md', 'knowz/agents/writer.md', 'knowz/agents/knowledge-worker.md',
    ...['plugins/knowz', 'antigravity/knowz'].flatMap(dir =>
      ['search', 'browse', 'ask', 'amend', 'save'].map(action => dir + '/skills/knowz-' + action + '/SKILL.md')),
    ...['auto', 'flush'].map(action => 'plugins/knowz/skills/knowz-' + action + '/SKILL.md'),
  ]) {
    const start = read(path).split('\n## ')[0];
    assert.match(start, /knowz-secrets/, path);
    assert.match(start, /never queue/i, path);
  }
});

test('same private handoff contract across distributions without execution permissions or preview paths', () => {
  const roots = ['knowz', 'plugins/knowz', 'antigravity/knowz'];
  const variants = roots.map(dir => read(dir + '/skills/knowz-secrets/SKILL.md'));
  const body = text => text.slice(text.indexOf('# Knowz Secrets'));
  for (const dir of roots) {
    for (const file of ['references/managed-api.md', 'scripts/managed.mjs']) {
      assert.equal(read(dir + '/skills/knowz-secrets/' + file), read('knowz/skills/knowz-secrets/' + file));
    }
  }
  for (const skill of variants) {
    assert.equal(body(skill), body(variants[0]));
    const commands = skill.split('\n').filter(line => line.startsWith('knowz secret '));
    for (const command of commands) {
      assert.match(command, /--profile PROFILE/);
      assert.notEqual(command.includes('--managed'), command.includes('--vault VAULT_ID'));
    }
    for (const action of ['create', 'list', 'use', 'rotate']) {
      assert.ok(commands.some(line => line.startsWith('knowz secret ' + action + ' ') && line.includes('--managed')));
    }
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
