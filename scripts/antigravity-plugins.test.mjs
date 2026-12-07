import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

for (const name of ['knowz', 'knowzcode']) {
  test(`antigravity/${name} satisfies Marketplace plugin requirements`, () => {
    const dir = join(ROOT, 'antigravity', name);
    const plugin = read(`antigravity/${name}/plugin.json`);
    assert.match(plugin.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(plugin.name, name);
    assert.ok(!/^(antigravity|gemini|claude|cursor)/i.test(plugin.displayName), 'displayName must not lead with a host brand');
    assert.ok(!/(plugin|mcp)$/i.test(plugin.displayName), 'displayName must not end in Plugin or MCP');
    assert.match(plugin.version, /^\d+\.\d+\.\d+$/);
    assert.ok(plugin.description.length >= 100 && plugin.description.length <= 200);
    assert.ok(existsSync(join(dir, plugin.logo)), 'logo must be bundled');
    assert.ok(plugin.suggestedPrompts.length >= 1 && plugin.suggestedPrompts.length <= 3);
    assert.ok(plugin.author.url.startsWith('https://'));
    assert.ok(existsSync(join(dir, 'README.md')));
    assert.ok(!existsSync(join(dir, 'hooks.json')), 'no hooks: Marketplace forbids default-on data egress');
    for (const skill of readdirSync(join(dir, 'skills'))) {
      const body = readFileSync(join(dir, 'skills', skill, 'SKILL.md'), 'utf8');
      assert.match(body, new RegExp(`^---\\nname: ${skill}\\n`), `${skill} frontmatter name must match its folder`);
    }
  });
}

test('antigravity/knowz bundles only the hosted Knowz MCP endpoint, with no credentials', () => {
  const cfg = read('antigravity/knowz/mcp_config.json');
  const servers = Object.values(cfg.mcpServers);
  assert.equal(servers.length, 1);
  assert.equal(servers[0].url, 'https://mcp.knowz.io/mcp');
  assert.ok(!('headers' in servers[0]) && !('env' in servers[0]) && !('variables' in servers[0]));
});

test('antigravity/knowzcode bundles no MCP server (KnowzCode stays separate from Knowz)', () => {
  assert.ok(!existsSync(join(ROOT, 'antigravity', 'knowzcode', 'mcp_config.json')));
});

test('antigravity/knowzcode is in sync with knowzcode/.gemini', () => {
  execFileSync('node', [join(ROOT, 'scripts', 'build-antigravity-knowzcode.mjs'), '--check'], { stdio: 'pipe' });
});

test('Gemini subagents only use tool names Gemini CLI accepts', () => {
  const dir = join(ROOT, 'knowzcode', '.gemini', 'agents');
  for (const file of readdirSync(dir)) {
    assert.ok(!/^\s+- edit_file$/m.test(readFileSync(join(dir, file), 'utf8')), `${file} uses invalid Gemini tool edit_file (use replace)`);
  }
});
