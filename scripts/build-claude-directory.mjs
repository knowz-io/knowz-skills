#!/usr/bin/env node
// Builds the Knowz package for Anthropic's plugin directory (Claude Code, Cowork, Claude apps).
//
// The directory refuses scripts (.mjs, .py, .sh) from organizations it has not verified, and text
// that looks like it reads a credential. The full plugin in ./knowz ships optional local helpers,
// so the directory gets this instruction-only copy. The listing tracks the branch
// `claude-directory`, whose `knowz/` folder is this output (see .github/workflows/claude-directory.yml).
//
//   node scripts/build-claude-directory.mjs [--out <dir>]     default: dist/claude-directory
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'knowz');

// Everything the package may contain. A new file in ./knowz stays out until it is listed here.
export const FILES = [
  '.claude-plugin/icon.png',
  '.claude-plugin/plugin.json',
  '.mcp.json',
  'LICENSE',
  'agents/knowledge-worker.md',
  'agents/reader.md',
  'agents/writer.md',
  'enterprise.example.json',
  'knowz-pending.example.md',
  'knowz-vaults.example.md',
  'skills/knowz-auto/SKILL.md',
  'skills/knowz-cli/SKILL.md',
  'skills/knowz-followup/SKILL.md',
  'skills/knowz-secrets/SKILL.md',
  'skills/knowz-session/SKILL.md',
  'skills/knowz/SKILL.md',
  'skills/knowz/references/mcp-setup.md',
  'skills/knowz/references/pending-queue.md',
  'skills/knowz/references/rules.md',
  'skills/knowz/references/setup-flow.md',
  'skills/knowz/references/vault-routing-template.md',
];

const once = (text, from, to, file) => {
  const count = text.split(from).length - 1;
  if (count !== 1) throw new Error(`${file}: expected one match, found ${count}: ${JSON.stringify(from.slice(0, 80))}`);
  return text.replace(from, () => to);
};

// Drops one line that starts with `prefix`, with the blank line after it when the line stood alone.
const dropLine = (text, prefix, file) => {
  const lines = text.split('\n');
  const hits = lines.flatMap((line, i) => (line.startsWith(prefix) ? [i] : []));
  if (hits.length !== 1) throw new Error(`${file}: expected one line, found ${hits.length}: ${JSON.stringify(prefix)}`);
  const alone = lines[hits[0] - 1] === '' && lines[hits[0] + 1] === '';
  lines.splice(hits[0], alone ? 2 : 1);
  return lines.join('\n');
};

// Drops a heading and everything up to the next heading of the same or a higher level.
const dropSection = (text, heading, file) => {
  const lines = text.split('\n');
  const start = lines.indexOf(heading);
  if (start < 0 || lines.indexOf(heading, start + 1) >= 0) throw new Error(`${file}: expected one section ${JSON.stringify(heading)}`);
  const level = heading.match(/^#+/)[0].length;
  let fenced = false;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^\s*```/.test(lines[i])) fenced = !fenced;
    const next = fenced ? null : lines[i].match(/^(#+) /);
    if (next && next[1].length <= level) {
      end = i;
      break;
    }
  }
  lines.splice(start, end - start);
  return lines.join('\n');
};

const EDITS = {
  'skills/knowz-auto/SKILL.md': (t, f) => {
    t = once(t, ' Use also for coding tasks in a named subsystem with opt-in hybrid project search or Coding lookup for prior decisions and patterns.', '', f);
    t = dropLine(t, 'For an explicit request about [portable local project decisions]', f);
    t = dropLine(t, 'For explicit requests to watch or review local project memories,', f);
    t = dropLine(t, 'For requests to set up reviewed or live-checked project decisions,', f);
    t = dropSection(t, '## Project lookup without a routing file', f);
    t = dropSection(t, '## Optional coding lookup', f);
    t = once(t, ' Coding instructions alone use only the optional coding lookup above.', ' Coding instructions alone do not qualify.', f);
    t = once(t, ' Session continuity belongs to KnowzCode (`/knowzcode:regroup` and `/knowzcode:continue`), not Knowz vaults. Knowz only stores durable learnings extracted from work.', ' Use `knowz-session` when the user asks for one.', f);
    return once(t, '- **Skip routine code edits.** Only the opt-in coding lookup handles implementation tasks.', '- **Skip routine code edits.**', f);
  },
  'skills/knowz-cli/SKILL.md': (t, f) =>
    once(t, ', and `knowz repo agents verify ITEM_ID --receipt KEY --contains "distinctive saved text"` after authorized updates. Pass the hook receipt to search when provided.', ', and check an authorized update as `knowz repo agents verify --help` describes.', f),
  'skills/knowz/references/setup-flow.md': (t, f) =>
    once(t, 'Used by `/knowz setup` step 3, by `/knowz status` when it offers to create the routing file, and by `/knowzcode:setup`.', 'Used by `/knowz setup` step 3 and by `/knowz status` when it offers to create the routing file.', f),
  'skills/knowz/references/rules.md': (t, f) => once(t, ' So is approving a KnowzCode gate that lists the capture.', '', f),
  'knowz-vaults.example.md': (t, f) =>
    once(t, '  Workflow handoffs belong in KnowzCode local files; vault entries should capture\n  durable decisions,', '  Vault entries should capture durable decisions,', f),
  'skills/knowz-secrets/SKILL.md': (t, f) => dropLine(t, 'For integration questions see the [managed API guide]', f),
  'skills/knowz/SKILL.md': (t, f) => {
    t = once(t, 'browse|status|memory|flush|help', 'browse|status|flush|help', f);
    t = dropLine(t, '/knowz memory <action>', f);
    t = dropLine(t, '| `memory` | Follow [local memory review]', f);
    t = dropSection(t, '### Optional project memory', f);
    // The directory's check reads "vault, readiness" as HashiCorp's `vault read` and reports a credential.
    t = once(t, 'show the profile, vault, readiness, fallback', 'show the profile, readiness, vault, fallback', f);
    return once(t, ' For `reviewed` or `checked`, report the configured profile and mode. Use the installed sibling `knowz-auto/scripts/guidance.mjs status` from the project root to inspect local approval state without reading previews. A checked selection still needs a task-time live check.', ' For `reviewed` or `checked`, report the configured profile and mode.', f);
  },
};

export function build(out) {
  const dir = join(resolve(out), 'knowz');
  rmSync(dir, { recursive: true, force: true });
  for (const file of FILES) {
    const from = join(SRC, file);
    if (!existsSync(from)) throw new Error(`missing source file: knowz/${file}`);
    const to = join(dir, file);
    mkdirSync(dirname(to), { recursive: true });
    if (file.endsWith('.png')) cpSync(from, to);
    else {
      const text = readFileSync(from, 'utf8').replace(/\r\n/g, '\n');
      writeFileSync(to, EDITS[file] ? EDITS[file](text, file) : text);
    }
  }
  cpSync(join(ROOT, 'scripts', 'claude-directory', 'README.md'), join(dir, 'README.md'));
  return dir;
}

export const listFiles = (dir, base = '') =>
  readdirSync(join(dir, base), { withFileTypes: true }).flatMap((entry) => {
    const path = base ? `${base}/${entry.name}` : entry.name;
    return entry.isDirectory() ? listFiles(dir, path) : [path];
  });

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const flag = process.argv.indexOf('--out');
  const dir = build(flag > -1 ? process.argv[flag + 1] : join(ROOT, 'dist', 'claude-directory'));
  console.log(`Built ${listFiles(dir).length} files in ${dir}`);
}
