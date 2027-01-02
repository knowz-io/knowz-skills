#!/usr/bin/env node
// Assembles the Knowz Gemini CLI extension into a self-contained directory
// with gemini-extension.json at its root (ready for `gemini extensions install`
// and for publishing to knowz-io/gemini-knowz-extension with topic
// `gemini-cli-extension`).
//
//   node scripts/build-gemini-knowz-extension.mjs [--out <dir>]
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'antigravity', 'knowz');
const outFlag = process.argv.indexOf('--out');
const OUT = resolve(outFlag > -1 ? process.argv[outFlag + 1] : join(ROOT, 'dist', 'gemini-knowz'));

const manifest = JSON.parse(readFileSync(join(SRC, 'plugin.json'), 'utf8'));

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

writeFileSync(
  join(OUT, 'gemini-extension.json'),
  `${JSON.stringify(
    {
      name: 'knowz',
      version: manifest.version,
      description: 'Search, ask, browse, and save to your Knowz knowledge vaults from Gemini CLI via the hosted Knowz MCP server.',
      contextFileName: 'GEMINI.md',
      mcpServers: {
        knowz: {
          url: 'https://mcp.knowz.io/mcp',
          type: 'http',
        },
      },
    },
    null,
    2,
  )}\n`,
);

cpSync(join(SRC, 'LICENSE'), join(OUT, 'LICENSE'));

const skillsSrc = join(SRC, 'skills');
for (const name of readdirSync(skillsSrc)) {
  const from = join(skillsSrc, name);
  if (!statSync(from).isDirectory()) continue;
  const to = join(OUT, 'skills', name);
  mkdirSync(to, { recursive: true });
  const body = readFileSync(join(from, 'SKILL.md'), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace('bundled with this plugin (server `mcp`;', 'bundled with this extension (server `knowz`;');
  writeFileSync(join(to, 'SKILL.md'), body);
  if (name === 'knowz-secrets') {
    for (const resource of ['references/managed-api.md', 'scripts/managed.mjs']) {
      cpSync(join(from, resource), join(to, resource));
    }
  }
}

writeFileSync(
  join(OUT, 'GEMINI.md'),
  `# Knowz — Knowledge Management Extension

This Gemini CLI extension connects to the hosted Knowz MCP server (\`https://mcp.knowz.io/mcp\`, Streamable HTTP, MCP \`2024-11-05\` through \`2026-07-28\`) using browser OAuth (no static API keys in the extension).

## Available Skills

- \`knowz-setup\` — Check connectivity and choose optional project guidance or verification reminders with Knowz CLI 0.5.17+

- \`knowz-search\` — Semantic search across your Knowz vaults (read-only)
- \`knowz-ask\` — Grounded Q&A with citations against your vaults (read-only)
- \`knowz-browse\` — Explore vaults, topics, contents, and recent activity (read-only)
- \`knowz-session\` — Owner briefs and opt-in progress reports on existing items
- \`knowz-followup\` — Schedule personal check-backs, review due items and record outcomes
- \`knowz-secrets\` — Private storage and authorized one-use handoffs outside Knowledge
- \`knowz-save\` — Capture a decision, pattern, or learning after showing the exact entry for user approval
- \`knowz-amend\` — Apply a targeted edit via \`amend_knowledge_async\` (deterministic GUID \`amendRequestId\`) + \`get_amend_request_status\` polling after user approval

## Core Rules

- Use authorized research without setup. Honor project scope, privacy, offline policy and agent consent. Follow knowz-search before any discovery.
- For Knowledge writes, obtain explicit user approval of the title, vault, and content (or delta).
- Route credentials to \`knowz-secrets\` before search or capture. Never send values to Knowledge.
- Prefer \`amend_knowledge_async\` + \`get_amend_request_status\` polling for partial edits (fall back to deprecated \`amend_knowledge\` only on older self-hosted servers). Never fall back to creating a duplicate item on \`staleBase\`, \`failed\`, or \`cancelled\`.
- If the connected server also exposes SEP-2640 playbooks (\`knowz-vault-*\` via \`io.modelcontextprotocol/skills\`), execute each read or write once — never duplicate vault writes across local skills and server playbooks.
- KnowzCode (structured TDD workflow) is a separate extension (\`knowz-io/gemini-knowzcode-extension\`).
`,
);

writeFileSync(
  join(OUT, 'README.md'),
  `# Knowz for Gemini CLI

Search, ask, browse, and save to your [Knowz](https://knowz.io) knowledge vaults directly from Gemini CLI via the hosted Knowz MCP server.

## Install

\`\`\`bash
gemini extensions install https://github.com/knowz-io/gemini-knowz-extension --auto-update
\`\`\`

On first use, Gemini CLI opens your browser to sign in to Knowz (OAuth 2.1 with PKCE and dynamic client registration — no API keys stored in the extension). New to Knowz? Create an account at https://app.knowz.io/register.

## What's Included

- **MCP Server:** \`https://mcp.knowz.io/mcp\` (Streamable HTTP, MCP \`2024-11-05\` through \`2026-07-28\`)
- **Context:** \`GEMINI.md\`
- **Skills:**
  - \`knowz-setup\` — optional project guidance and verification
  - \`knowz-search\` — semantic search across vaults
  - \`knowz-ask\` — grounded Q&A with cited sources
  - \`knowz-browse\` — inspect vaults, contents, and topics
  - \`knowz-session\` — Owner briefs and opt-in progress reports on existing items
  - \`knowz-followup\` — Schedule personal check-backs, review due items and record outcomes
  - \`knowz-secrets\` — private storage and authorized one-use handoffs outside Knowledge
  - \`knowz-save\` — user-confirmed knowledge capture with duplicate check
  - \`knowz-amend\` — user-confirmed targeted edit via \`amend_knowledge_async\`

## Privacy & Support

- No hooks, no binaries, no background egress. Writes require explicit user approval first.
- Privacy policy: https://knowz.io/privacy
- Support: support@knowz.io · Status: https://status.knowz.io
- Source repository: https://github.com/knowz-io/knowz-skills

Looking for the structured TDD workflow? Install the separate KnowzCode extension: https://github.com/knowz-io/gemini-knowzcode-extension.
`,
);

console.log(`Gemini extension knowz v${manifest.version} -> ${OUT}`);
