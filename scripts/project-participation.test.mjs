import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '..');
function checkGuidance(path) {
  const body = readFileSync(path, 'utf8');
  for (const command of [
    'repo agents doctor', 'repo agents search', 'repo agents verify', 'repo agents remove',
    '--dry-run', '--participation', '--vault', '--receipt', '--contains',
    'claude,codex,gemini,antigravity,grok,cursor',
  ]) {
    assert.ok(body.includes(command), path + ' needs ' + command);
  }
  assert.match(body, /skip/i);
  assert.match(body, /trust/);
  assert.doesNotMatch(body, /--vault [0-9a-f]{8}-|\/Users\//i);
  return body;
}

for (const [client, path] of [
  ['Claude Code', 'knowz/skills/knowz/SKILL.md'],
  ['Codex', 'plugins/knowz/skills/knowz-setup/SKILL.md'],
  ['Antigravity', 'antigravity/knowz/skills/knowz-setup/SKILL.md'],
]) {
  test(client + ' onboarding offers reversible project choices and verification', () => {
    checkGuidance(resolve(root, path));
  });
}

test('the generated Gemini extension offers setup with the correct MCP server', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'gemini setup '));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, [join(root, 'scripts/build-gemini-knowz-extension.mjs'), '--out', out]);
  const body = checkGuidance(join(out, 'skills/knowz-setup/SKILL.md'));
  assert.match(body, /server `knowz`/);
  assert.ok(JSON.parse(readFileSync(join(out, 'gemini-extension.json'), 'utf8')).mcpServers.knowz);
});

test('no default hooks are introduced', () => {
  for (const path of ['knowz/hooks/hooks.json', 'plugins/knowz/hooks/hooks.json', 'antigravity/knowz/hooks.json']) {
    assert.equal(existsSync(resolve(root, path)), false);
  }
});
