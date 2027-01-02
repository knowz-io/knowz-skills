import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MCP_SKILLS_EXTENSION_ID,
  buildMcpSkillsManifest,
  serializeManifest,
} from './build-mcp-skills-manifest.mjs';
import {
  MCP_STATELESS_REVISION,
  McpSkillsError,
  createMcpSkillsProvider,
} from './lib/mcp-skills-provider.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

test('committed mcp-skills/manifest.json matches deterministic generator output', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'knowz', 'package.json'), 'utf8'));
  const manifest = buildMcpSkillsManifest({ packageVersion: pkg.version });
  const committed = readFileSync(join(ROOT, 'mcp-skills', 'manifest.json'), 'utf8');

  assert.equal(committed, serializeManifest(manifest));
  assert.equal(manifest.extension, MCP_SKILLS_EXTENSION_ID);
  assert.equal(manifest.packageVersion, pkg.version);
  assert.equal(manifest.skills.length, 3);
  assert.deepEqual(
    manifest.skills.map((s) => s.frontmatter.name),
    ['knowz-vault-amend', 'knowz-vault-capture', 'knowz-vault-research']
  );
});

test('build-mcp-skills-manifest.mjs --check exits 0 against committed manifest', () => {
  const out = execFileSync(
    process.execPath,
    [join(ROOT, 'scripts', 'build-mcp-skills-manifest.mjs'), '--check'],
    { encoding: 'utf8' }
  );
  assert.match(out, /up to date/i);
});

test('provider advertises SEP-2640 capabilities and serves paginated skills/list for 2026-07-28 and 1.x', () => {
  const provider = createMcpSkillsProvider();
  const caps = provider.getServerCapabilities();

  assert.deepEqual(caps, {
    resources: {},
    extensions: {
      'io.modelcontextprotocol/skills': {
        directoryRead: true,
      },
    },
  });

  const page1 = provider.handleSkillsList({ limit: 2, protocolVersion: MCP_STATELESS_REVISION });
  assert.equal(page1.resultType, 'complete');
  assert.equal(page1.ttlMs, 300_000);
  assert.equal(page1.cacheScope, 'private');
  assert.equal(page1.skills.length, 2);
  assert.equal(page1.nextCursor, '2');

  const page2 = provider.handleSkillsList({
    cursor: page1.nextCursor,
    limit: 2,
    protocolVersion: MCP_STATELESS_REVISION,
  });
  assert.equal(page2.skills.length, 1);
  assert.equal(page2.nextCursor, undefined);

  // Older 1.x revisions omit 2026-07-28 stateless envelope keys
  const legacyList = provider.handleSkillsList({ protocolVersion: '2025-11-25' });
  assert.equal(legacyList.resultType, undefined);
  assert.equal(legacyList.ttlMs, undefined);
  assert.equal(legacyList.skills.length, 3);

  // Wire resources omit internal filesystem `path`
  for (const skill of legacyList.skills) {
    assert.ok(skill.uri.startsWith('skill://'));
    assert.equal(typeof skill.frontmatter.name, 'string');
    assert.equal(typeof skill.frontmatter.description, 'string');
    assert.ok(skill.resources.length >= 2);
    for (const resource of skill.resources) {
      assert.equal('path' in resource, false);
      assert.match(resource.digest, /^sha256:[a-f0-9]{64}$/);
      assert.ok(Number.isInteger(resource.size) && resource.size > 0);
    }
  }
});

test('provider serves skills/get, resources/read, and resources/directory/read with SHA-256 verification', () => {
  const provider = createMcpSkillsProvider();

  const got = provider.handleSkillsGet({ uri: 'skill://knowz-vault-amend/SKILL.md' });
  assert.equal(got.resultType, 'complete');
  assert.equal(got.skill.frontmatter.name, 'knowz-vault-amend');
  assert.equal(got.skill.resources.length, 2);

  const skillFile = provider.handleResourceRead({ uri: 'skill://knowz-vault-amend/SKILL.md' });
  assert.equal(skillFile.resultType, 'complete');
  assert.equal(skillFile.contents.length, 1);
  assert.equal(skillFile.contents[0].mimeType, 'text/markdown');
  assert.match(skillFile.contents[0].text, /amend_knowledge_async/);
  assert.match(skillFile.contents[0].text, /get_amend_request_status/);
  assert.match(skillFile.contents[0].text, /bulk_rename_knowledge/);
  assert.match(skillFile.contents[0].text, /consolidate_knowledge_items/);
  assert.match(skillFile.contents[0].text, /search_by_title_pattern/);

  const refFile = provider.handleResourceRead({
    uri: 'skill://knowz-vault-amend/references/async-amend.md',
  });
  assert.match(refFile.contents[0].text, /staleBase/);

  const dir = provider.handleResourceDirectoryRead({ uri: 'skill://knowz-vault-amend/references' });
  assert.equal(dir.resultType, 'complete');
  assert.deepEqual(
    dir.resources.map((r) => r.uri),
    ['skill://knowz-vault-amend/references/async-amend.md']
  );
});

test('served capture playbook separates personal checks from shared comments', () => {
  const provider = createMcpSkillsProvider();
  const uri = 'skill://knowz-vault-capture/SKILL.md';
  const { text } = provider.handleResourceRead({ uri }).contents[0];
  assert.match(text, /private personal follow-up.*get_attention_summary.*list_follow_ups/i);
  assert.match(text, /create_follow_up.*check_follow_up.*`by`/);
  assert.match(text, /add_comment.*includeInParentSearch: false/);
  assert.match(text, /never automatically copy personal follow-up text/i);
});

test('provider fails closed on tampered skill file, unknown URI, and path traversal attempts', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'knowz-mcp-skills-test-'));
  try {
    const skillsCopy = join(scratch, 'skills');
    const manifestCopy = join(scratch, 'manifest.json');
    cpSync(join(ROOT, 'mcp-skills', 'skills'), skillsCopy, { recursive: true });
    cpSync(join(ROOT, 'mcp-skills', 'manifest.json'), manifestCopy);

    const provider = createMcpSkillsProvider({
      manifestPath: manifestCopy,
      skillsDir: skillsCopy,
    });

    // Reject path traversal and malformed URIs
    for (const badUri of [
      'file:///etc/passwd',
      'skill://knowz-vault-amend/../secret.md',
      'skill://knowz-vault-amend/./SKILL.md',
      'skill://',
    ]) {
      assert.throws(
        () => provider.handleResourceRead({ uri: badUri }),
        (err) => err instanceof McpSkillsError && err.code === -32602
      );
    }

    // Reject unknown skill URI with -32602 (SEP-2640) and missing resources with -32602 on 2026-07-28 / -32002 on 1.x
    assert.throws(
      () => provider.handleSkillsGet({ uri: 'skill://does-not-exist/SKILL.md' }),
      (err) => err instanceof McpSkillsError && err.code === -32602
    );
    assert.throws(
      () => provider.handleResourceRead({ uri: 'skill://knowz-vault-amend/references/missing.md' }),
      (err) => err instanceof McpSkillsError && err.code === -32602
    );
    assert.throws(
      () =>
        provider.handleResourceRead({
          uri: 'skill://knowz-vault-amend/references/missing.md',
          protocolVersion: '2025-11-25',
        }),
      (err) => err instanceof McpSkillsError && err.code === -32002
    );
    assert.throws(
      () => provider.handleSkillsList({ cursor: 'not-a-number' }),
      (err) => err instanceof McpSkillsError && err.code === -32602
    );

    // Tamper with a file after manifest load -> fail closed on digest/size check
    const targetFile = join(skillsCopy, 'knowz-vault-amend', 'SKILL.md');
    writeFileSync(targetFile, `${readFileSync(targetFile, 'utf8')}\n<!-- tampered -->`, 'utf8');
    assert.throws(
      () => provider.handleResourceRead({ uri: 'skill://knowz-vault-amend/SKILL.md' }),
      (err) => err instanceof McpSkillsError && err.code === -32603 && /Integrity verification failed/.test(err.message)
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
