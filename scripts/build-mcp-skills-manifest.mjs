#!/usr/bin/env node
// Generates and verifies mcp-skills/manifest.json for the MCP Skills extension
// (io.modelcontextprotocol/skills, SEP-2640) and MCP protocol 2026-07-28.
//
// Usage:
//   node scripts/build-mcp-skills-manifest.mjs          # write mcp-skills/manifest.json
//   node scripts/build-mcp-skills-manifest.mjs --check  # exit non-zero if stale

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

export const MCP_SKILLS_EXTENSION_ID = 'io.modelcontextprotocol/skills';
export const DEFAULT_TTL_MS = 300_000;
export const DEFAULT_CACHE_SCOPE = 'private';

const MIME_BY_EXT = {
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.yaml': 'application/yaml',
  '.yml': 'application/yaml',
};

export function mimeTypeForPath(relPath) {
  return MIME_BY_EXT[extname(relPath).toLowerCase()] ?? 'application/octet-stream';
}

export function sha256Digest(buffer) {
  return `sha256:${createHash('sha256').update(buffer).digest('hex')}`;
}

export function parseYamlScalar(rawValue) {
  const trimmed = rawValue.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return JSON.parse(trimmed);
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

export function parseFrontmatterJson(markdownText, filePath = 'SKILL.md') {
  const match = markdownText.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    throw new Error(`Missing YAML frontmatter in ${filePath}`);
  }

  const frontmatter = {};
  const lines = match[1].split(/\r?\n/);
  let activeArrayKey = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (activeArrayKey && /^\s+-\s+(.+)$/.test(line)) {
      const itemMatch = line.match(/^\s+-\s+(.+)$/);
      frontmatter[activeArrayKey].push(parseYamlScalar(itemMatch[1]));
      continue;
    }

    activeArrayKey = null;
    const entryMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!entryMatch) {
      throw new Error(`Unsupported frontmatter line in ${filePath}: ${line}`);
    }

    const [, key, rest] = entryMatch;
    if (rest.trim() === '') {
      frontmatter[key] = [];
      activeArrayKey = key;
    } else if (rest.trim().startsWith('[') && rest.trim().endsWith(']')) {
      const inner = rest.trim().slice(1, -1).trim();
      frontmatter[key] = inner
        ? inner.split(',').map((part) => parseYamlScalar(part))
        : [];
    } else {
      frontmatter[key] = parseYamlScalar(rest);
    }
  }

  if (typeof frontmatter.name !== 'string' || !frontmatter.name.trim()) {
    throw new Error(`Frontmatter missing required non-empty "name" in ${filePath}`);
  }
  if (typeof frontmatter.description !== 'string' || !frontmatter.description.trim()) {
    throw new Error(`Frontmatter missing required non-empty "description" in ${filePath}`);
  }

  return frontmatter;
}

function walkFilesSorted(dir, root = dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesSorted(full, root));
    } else if (entry.isFile()) {
      results.push(relative(root, full).split('\\').join('/'));
    }
  }
  return results;
}

export function buildMcpSkillsManifest({
  skillsDir = join(ROOT, 'mcp-skills', 'skills'),
  packageVersion = JSON.parse(readFileSync(join(ROOT, 'knowz', 'package.json'), 'utf8')).version,
  ttlMs = DEFAULT_TTL_MS,
  cacheScope = DEFAULT_CACHE_SCOPE,
} = {}) {
  if (!existsSync(skillsDir)) {
    throw new Error(`MCP skills source directory not found: ${skillsDir}`);
  }

  const skillDirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const skills = [];

  for (const entry of skillDirs) {
    const skillId = entry.name;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(skillId)) {
      throw new Error(`Invalid MCP skill directory name "${skillId}" (expected lowercase kebab-case)`);
    }

    const skillRoot = join(skillsDir, skillId);
    const skillMdPath = join(skillRoot, 'SKILL.md');
    if (!existsSync(skillMdPath)) {
      throw new Error(`MCP skill directory "${skillId}" is missing SKILL.md`);
    }

    const skillMdText = readFileSync(skillMdPath, 'utf8');
    const frontmatter = parseFrontmatterJson(skillMdText, skillMdPath);
    if (frontmatter.name !== skillId) {
      throw new Error(
        `MCP skill frontmatter name "${frontmatter.name}" must match directory name "${skillId}"`
      );
    }

    const relFiles = walkFilesSorted(skillRoot);
    // Keep SKILL.md first, then remaining files in deterministic lexicographic order.
    relFiles.sort((a, b) => {
      if (a === 'SKILL.md') return -1;
      if (b === 'SKILL.md') return 1;
      return a.localeCompare(b);
    });

    const resources = relFiles.map((relPath) => {
      const fullPath = join(skillRoot, relPath);
      const bytes = readFileSync(fullPath);
      return {
        uri: `skill://${skillId}/${relPath}`,
        path: `${skillId}/${relPath}`,
        mimeType: mimeTypeForPath(relPath),
        size: bytes.byteLength,
        digest: sha256Digest(bytes),
      };
    });

    skills.push({
      uri: `skill://${skillId}/SKILL.md`,
      frontmatter,
      resources,
    });
  }

  return {
    schemaVersion: 1,
    extension: MCP_SKILLS_EXTENSION_ID,
    protocolCompatibility: {
      minRevision: '2024-11-05',
      preferredRevision: '2026-07-28',
    },
    packageVersion,
    capabilities: {
      resources: {},
      extensions: {
        [MCP_SKILLS_EXTENSION_ID]: {
          directoryRead: true,
        },
      },
    },
    caching: {
      ttlMs,
      cacheScope,
    },
    skills,
  };
}

export function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const outFlag = process.argv.indexOf('--out');
  const outPath = resolve(
    outFlag > -1 && process.argv[outFlag + 1]
      ? process.argv[outFlag + 1]
      : join(ROOT, 'mcp-skills', 'manifest.json')
  );

  const manifest = buildMcpSkillsManifest();
  const serialized = serializeManifest(manifest);

  if (checkOnly) {
    if (!existsSync(outPath)) {
      console.error(`MCP skills manifest missing: ${outPath}`);
      process.exit(1);
    }
    const existing = readFileSync(outPath, 'utf8');
    if (existing !== serialized) {
      console.error(
        `MCP skills manifest is stale: ${outPath}\nRun: node scripts/build-mcp-skills-manifest.mjs`
      );
      process.exit(1);
    }
    console.log(`MCP skills manifest is up to date (${manifest.skills.length} skills).`);
    return;
  }

  writeFileSync(outPath, serialized, 'utf8');
  console.log(`Wrote ${outPath} (${manifest.skills.length} skills).`);
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main();
}
