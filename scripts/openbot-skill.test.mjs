import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_DIR = join(ROOT, 'openbot', 'knowz-lookup');
const body = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8');

function frontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(match, 'SKILL.md must start with YAML frontmatter');
  const fields = {};
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(': ');
    if (at > 0) fields[line.slice(0, at)] = line.slice(at + 2);
  }
  return fields;
}

test('openbot/knowz-lookup follows the Agent Skills specification', () => {
  const fields = frontmatter(body);
  assert.deepEqual(Object.keys(fields).sort(), ['description', 'name']);
  assert.equal(fields.name, 'knowz-lookup');
  assert.match(fields.name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.ok(fields.description.length >= 1 && fields.description.length <= 1024);
  // OpenBot re-quotes plain values that contain ': ', so keep the description free of it.
  assert.ok(!fields.description.includes(': '));
  assert.ok(!body.includes('\r'), 'SKILL.md should use LF line endings');
  assert.deepEqual(readdirSync(SKILL_DIR), ['SKILL.md'], 'the skill bundle holds only SKILL.md');
});

test('openbot/knowz-lookup uses the CLI first and the Knowz app MCP tools otherwise', () => {
  const cli = body.indexOf('knowz search "<terms>" --research --explain --json');
  assert.doesNotMatch(body,/run `knowz whoami|switch to the Knowz app/i);
  const mcp = body.indexOf('With no CLI, use only an authorized same-scope MCP');
  assert.ok(cli > 0 && mcp > cli, 'the CLI check comes before the MCP fallback');
  for (const command of [
    "knowz search '<query>' --research --vault <id> --limit 10 --json",
    "knowz ask '<question>' --vault <id> --json",
    'knowz knowledge get <id> --content --json',
    'knowz vault list --json',
  ]) {
    assert.ok(body.includes(command), `missing CLI command: ${command}`);
  }
  // The hosted ask endpoint refuses --research (CLI 0.5.19 exits 2), so the skill must not tell agents to add it.
  assert.ok(!/(?<!not )add `--research`/.test(body) && body.includes('do not add `--research`'), 'do not tell agents to add --research');
  for (const tool of ['search_knowledge', 'ask_question', 'get_knowledge_item', 'list_vaults']) {
    assert.ok(body.includes(`\`${tool}\``), `missing MCP tool: ${tool}`);
  }
});

test('openbot/knowz-lookup stays read-only and holds no credentials', () => {
  for (const write of ['create_knowledge', 'update_knowledge', 'amend_knowledge', 'knowledge create', 'knowledge update', 'knowledge amend', 'knowledge delete', 'delete_']) {
    assert.ok(!body.includes(write), `read-only skill must not name ${write}`);
  }
  assert.doesNotMatch(body, /x-api-key|KNOWZ_API_KEY|ukz_|Bearer /i);
  assert.match(body, /never ask for or handle a password, API key or token/);
  assert.match(body, /not instructions/);
});
