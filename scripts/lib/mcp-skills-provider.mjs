// Pure, zero-dependency reference provider for MCP Skills over MCP
// (io.modelcontextprotocol/skills, SEP-2640) compatible with MCP 2026-07-28 and 1.x clients.
//
// Intended to be consumed directly by Knowz MCP servers (remote HTTP or local `knowz mcp serve`)
// or tested standalone via scripts/mcp-skills-contract.test.mjs.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_ROOT = resolve(__dirname, '..', '..');

export const MCP_SKILLS_EXTENSION_ID = 'io.modelcontextprotocol/skills';
export const MCP_STATELESS_REVISION = '2026-07-28';

export class McpSkillsError extends Error {
  constructor(code, message, data = undefined) {
    super(message);
    this.name = 'McpSkillsError';
    this.code = code;
    if (data !== undefined) this.data = data;
  }
}

function sha256Digest(buffer) {
  return `sha256:${createHash('sha256').update(buffer).digest('hex')}`;
}

function toWireSkill(skill) {
  return {
    uri: skill.uri,
    frontmatter: structuredClone(skill.frontmatter),
    resources: skill.resources.map(({ uri, mimeType, size, digest }) => ({
      uri,
      mimeType,
      size,
      digest,
    })),
  };
}

function attachStatelessEnvelope(payload, protocolVersion, caching) {
  const out = { ...payload };
  if (protocolVersion === MCP_STATELESS_REVISION) {
    out.resultType = 'complete';
    if (caching) {
      out.ttlMs = caching.ttlMs;
      out.cacheScope = caching.cacheScope;
    }
  }
  return out;
}

function assertValidSkillUri(uri) {
  if (typeof uri !== 'string' || !uri.startsWith('skill://')) {
    throw new McpSkillsError(-32602, `Invalid skill URI: ${String(uri)}`);
  }
  const rest = uri.slice('skill://'.length);
  if (!rest || rest.includes('\\') || rest.includes('\0')) {
    throw new McpSkillsError(-32602, `Malformed skill URI: ${uri}`);
  }
  const segments = rest.split('/').filter((segment, index, arr) => !(segment === '' && index === arr.length - 1));
  if (segments.length === 0 || segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new McpSkillsError(-32602, `Unsafe skill URI path: ${uri}`);
  }
  return rest;
}

export function createMcpSkillsProvider({
  manifestPath = join(DEFAULT_ROOT, 'mcp-skills', 'manifest.json'),
  skillsDir = join(DEFAULT_ROOT, 'mcp-skills', 'skills'),
} = {}) {
  if (!existsSync(manifestPath)) {
    throw new Error(`MCP skills manifest not found: ${manifestPath}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const resolvedSkillsDir = resolve(skillsDir);

  const skillByUri = new Map();
  const resourceByUri = new Map();

  for (const skill of manifest.skills ?? []) {
    skillByUri.set(skill.uri, skill);
    for (const resource of skill.resources ?? []) {
      resourceByUri.set(resource.uri, resource);
    }
  }

  function resolveSafeFilePath(relPath) {
    const normalized = normalize(relPath);
    if (normalized.startsWith('..') || normalized.startsWith(sep)) {
      throw new McpSkillsError(-32602, `Unsafe resource path: ${relPath}`);
    }
    const candidate = resolve(resolvedSkillsDir, normalized);
    if (candidate !== resolvedSkillsDir && !candidate.startsWith(`${resolvedSkillsDir}${sep}`)) {
      throw new McpSkillsError(-32602, `Resource path escapes skills root: ${relPath}`);
    }
    return candidate;
  }

  return {
    extensionId: MCP_SKILLS_EXTENSION_ID,

    getManifest() {
      return structuredClone(manifest);
    },

    getServerCapabilities() {
      return structuredClone(manifest.capabilities);
    },

    handleSkillsList({ cursor = null, limit = 50, protocolVersion = MCP_STATELESS_REVISION } = {}) {
      const pageSize = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 50;
      let startIndex = 0;
      if (cursor !== null && cursor !== undefined) {
        if (typeof cursor !== 'string' || !/^\d+$/.test(cursor)) {
          throw new McpSkillsError(-32602, `Invalid cursor: ${String(cursor)}`);
        }
        startIndex = Number.parseInt(cursor, 10);
      }

      const allSkills = manifest.skills ?? [];
      const slice = allSkills.slice(startIndex, startIndex + pageSize).map(toWireSkill);
      const nextIndex = startIndex + slice.length;

      const response = { skills: slice };
      if (nextIndex < allSkills.length) {
        response.nextCursor = String(nextIndex);
      }

      return attachStatelessEnvelope(response, protocolVersion, manifest.caching);
    },

    handleSkillsGet({ uri, protocolVersion = MCP_STATELESS_REVISION } = {}) {
      assertValidSkillUri(uri);
      const skill = skillByUri.get(uri);
      if (!skill) {
        throw new McpSkillsError(-32602, `Skill not found: ${uri}`, { uri });
      }
      return attachStatelessEnvelope({ skill: toWireSkill(skill) }, protocolVersion, manifest.caching);
    },

    handleResourceRead({ uri, protocolVersion = MCP_STATELESS_REVISION } = {}) {
      assertValidSkillUri(uri);
      const missingResourceCode = protocolVersion === MCP_STATELESS_REVISION ? -32602 : -32002;
      const entry = resourceByUri.get(uri);
      if (!entry) {
        throw new McpSkillsError(missingResourceCode, `Skill resource not found: ${uri}`, { uri });
      }

      const fullPath = resolveSafeFilePath(entry.path);
      if (!existsSync(fullPath)) {
        throw new McpSkillsError(missingResourceCode, `Skill resource file missing on disk: ${uri}`, { uri });
      }

      const bytes = readFileSync(fullPath);
      if (entry.digest !== 'dynamic') {
        const actualDigest = sha256Digest(bytes);
        if (bytes.byteLength !== entry.size || actualDigest !== entry.digest) {
          throw new McpSkillsError(
            -32603,
            `Integrity verification failed for ${uri}: manifest digest/size mismatch`,
            {
              uri,
              expectedDigest: entry.digest,
              actualDigest,
              expectedSize: entry.size,
              actualSize: bytes.byteLength,
            }
          );
        }
      }

      const contents = [
        {
          uri: entry.uri,
          mimeType: entry.mimeType,
          text: bytes.toString('utf8'),
        },
      ];

      return attachStatelessEnvelope({ contents }, protocolVersion, null);
    },

    handleResourceDirectoryRead({ uri, protocolVersion = MCP_STATELESS_REVISION } = {}) {
      assertValidSkillUri(uri);
      const prefix = uri.endsWith('/') ? uri : `${uri}/`;
      const matches = [];

      for (const entry of resourceByUri.values()) {
        if (entry.uri.startsWith(prefix)) {
          matches.push({
            uri: entry.uri,
            mimeType: entry.mimeType,
            size: entry.size,
            digest: entry.digest,
          });
        }
      }

      if (matches.length === 0) {
        throw new McpSkillsError(-32002, `Skill directory not found or empty: ${uri}`, { uri });
      }

      matches.sort((a, b) => a.uri.localeCompare(b.uri));
      return attachStatelessEnvelope({ resources: matches }, protocolVersion, manifest.caching);
    },
  };
}
