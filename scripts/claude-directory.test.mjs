import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, listFiles } from './build-claude-directory.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(join(tmpdir(), 'knowz-claude-directory-'));
after(() => rmSync(out, { recursive: true, force: true }));
const dir = build(out);
const files = listFiles(dir);
const text = (file) => readFileSync(join(dir, file), 'utf8');
const markdown = files.filter((file) => file.endsWith('.md'));

test('only file types the directory accepts, under its size limit', () => {
  for (const file of files) {
    assert.match(file, /(\.(md|txt|json|ya?ml|png|jpe?g|gif|webp|ico)|^LICENSE)$/, file);
    assert.doesNotMatch(file, /(^|\/)(CLAUDE|CLAUDE\.local|AGENTS)\.md$/, file);
  }
  const bytes = files.filter((file) => !file.endsWith('.png')).reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
  assert.ok(bytes < 500 * 1024, `${bytes} bytes`);
});

test('nothing refers to a helper script that is not shipped', () => {
  for (const file of markdown) {
    assert.doesNotMatch(text(file), /\.(mjs|cjs|py|sh|ps1)\b|SKILL_DIR|process\.env/, file);
  }
});

test('nothing looks like it reads a credential', () => {
  for (const file of files.filter((name) => !name.endsWith('.png'))) {
    assert.doesNotMatch(text(file), /\bvault\W+read/i, `${file}: taken for HashiCorp's vault read`);
    assert.doesNotMatch(text(file), /--receipt|\b[A-Z_]*(API_KEY|_TOKEN|_SECRET)\b|\$\{?[A-Z_]*(KEY|TOKEN|SECRET)/, file);
  }
  const plugin = JSON.parse(text('.claude-plugin/plugin.json'));
  assert.equal(plugin.userConfig, undefined);
  assert.equal(plugin.hooks, undefined);
  assert.deepEqual(JSON.parse(text('.mcp.json')).mcpServers.knowz, { type: 'http', url: 'https://mcp.knowz.io/mcp' });
});

test('every relative link resolves inside the package', () => {
  for (const file of markdown) {
    for (const [, target] of text(file).matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)) {
      assert.ok(existsSync(join(dir, dirname(file), target)), `${file} -> ${target}`);
    }
  }
});

test('keeps the plugin version and offers only commands that exist', () => {
  const source = JSON.parse(readFileSync(join(ROOT, 'knowz/.claude-plugin/plugin.json'), 'utf8'));
  assert.equal(JSON.parse(text('.claude-plugin/plugin.json')).version, source.version);
  assert.match(text('skills/knowz-followup/SKILL.md'), /^name: knowz-followup$/m);
  assert.doesNotMatch(text('skills/knowz/SKILL.md'), /\/knowz memory|`memory`/);
});

test('sends nobody to KnowzCode, which is a separate plugin', () => {
  for (const file of markdown) assert.doesNotMatch(text(file), /\/knowzcode:|KnowzCode/, file);
});
