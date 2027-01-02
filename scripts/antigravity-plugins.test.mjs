import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
      assert.ok(!body.includes('\r'), `${skill} SKILL.md should use LF line endings`);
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

test('antigravity/knowz enforces async amend, MCP 2026-07-28 guidance, and SEP-2640 coexistence', () => {
  const readme = readFileSync(join(ROOT, 'antigravity', 'knowz', 'README.md'), 'utf8');
  const save = readFileSync(join(ROOT, 'antigravity', 'knowz', 'skills', 'knowz-save', 'SKILL.md'), 'utf8');
  const amend = readFileSync(join(ROOT, 'antigravity', 'knowz', 'skills', 'knowz-amend', 'SKILL.md'), 'utf8');

  assert.match(readme, /2024-11-05.*2026-07-28/);
  assert.match(readme, /SEP-2640|io\.modelcontextprotocol\/skills/);
  assert.match(save, /knowz-vault-capture/);
  assert.match(save, /never duplicate/i);
  assert.match(amend, /amend_knowledge_async/);
  assert.match(amend, /get_amend_request_status/);
  assert.match(amend, /deterministic GUID `amendRequestId`/);
  assert.match(amend, /amend_knowledge`/);
  assert.match(amend, /knowz-vault-amend/);
});

test('antigravity/knowzcode bundles no MCP server (KnowzCode stays separate from Knowz)', () => {
  assert.ok(!existsSync(join(ROOT, 'antigravity', 'knowzcode', 'mcp_config.json')));
});

test('antigravity/knowzcode documents skill-only execution and avoids non-existent Antigravity commands', () => {
  for (const skill of ['knowzcode-work', 'knowzcode-explore', 'knowzcode-audit']) {
    const body = readFileSync(join(ROOT, 'antigravity', 'knowzcode', 'skills', skill, 'SKILL.md'), 'utf8');
    assert.match(body, /Skill-only execution note \(Antigravity\)/, `${skill} must document skill-only execution`);
    assert.match(body, /knowzcode\/agent_roles\.md/, `${skill} must point to agent_roles.md fallback`);
  }
  const setup = readFileSync(join(ROOT, 'antigravity', 'knowzcode', 'skills', 'knowzcode-setup', 'SKILL.md'), 'utf8');
  assert.ok(!setup.includes('/knowz register'), 'antigravity knowzcode-setup must not reference /knowz register');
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

test('Gemini CLI extension builders emit separate valid Knowz and KnowzCode extensions', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'gemini-ext-test-'));
  try {
    const knowzOut = join(tmp, 'gemini-knowz');
    const kcOut = join(tmp, 'gemini-knowzcode');
    execFileSync('node', [join(ROOT, 'scripts', 'build-gemini-knowz-extension.mjs'), '--out', knowzOut], { stdio: 'pipe' });
    execFileSync('node', [join(ROOT, 'scripts', 'build-gemini-extension.mjs'), '--out', kcOut], { stdio: 'pipe' });

    const knowzExt = JSON.parse(readFileSync(join(knowzOut, 'gemini-extension.json'), 'utf8'));
    assert.equal(knowzExt.name, 'knowz');
    assert.equal(knowzExt.contextFileName, 'GEMINI.md');
    assert.equal(knowzExt.mcpServers?.knowz?.url, 'https://mcp.knowz.io/mcp');
    assert.equal(knowzExt.mcpServers?.knowz?.type, 'http');
    assert.ok(!('headers' in knowzExt.mcpServers.knowz));
    for (const doc of ['GEMINI.md', 'README.md']) {
      assert.match(readFileSync(join(knowzOut, doc), 'utf8'), /`knowz-followup`/);
    }
    const followup = readFileSync(join(knowzOut, 'skills', 'knowz-followup', 'SKILL.md'), 'utf8');
    assert.match(followup, /^name: knowz-followup$/m);
    assert.match(followup, /knowz-vault-capture/);
    assert.ok(existsSync(join(knowzOut, 'LICENSE')));
    const knowzSearch = readFileSync(join(knowzOut, 'skills', 'knowz-search', 'SKILL.md'), 'utf8');
    assert.match(knowzSearch, /server `knowz`/);

    for (const file of ['SKILL.md', 'references/managed-api.md', 'scripts/managed.mjs']) {
      const path = join('skills', 'knowz-secrets', file);
      assert.equal(readFileSync(join(knowzOut, path), 'utf8'), readFileSync(join(ROOT, 'antigravity', 'knowz', path), 'utf8'));
    }

    const kcExt = JSON.parse(readFileSync(join(kcOut, 'gemini-extension.json'), 'utf8'));
    assert.equal(kcExt.name, 'knowzcode');
    assert.equal(kcExt.contextFileName, 'GEMINI.md');
    assert.equal(kcExt.mcpServers, undefined);
    assert.ok(existsSync(join(kcOut, 'GEMINI.md')));
    assert.ok(existsSync(join(kcOut, 'README.md')));
    assert.ok(existsSync(join(kcOut, 'LICENSE')));
    assert.ok(existsSync(join(kcOut, 'skills', 'knowzcode-setup', 'templates', 'knowzcode', 'knowzcode_loop.md')));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
