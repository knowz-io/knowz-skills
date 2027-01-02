import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { SRC, problems } from './build-openai-directory.mjs';

const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), 'knowz-openai-'));
  cpSync(SRC, dir, { recursive: true });
  return dir;
};
const edit = (dir, file, from, to) => {
  const text = readFileSync(join(dir, file), 'utf8');
  assert.ok(text.includes(from), `${file} has no ${from}`);
  writeFileSync(join(dir, file), text.replace(from, () => to));
};

test('the OpenAI package meets the submission limits', () => assert.deepEqual(problems(), []));

test('the check refuses what OpenAI refuses', () => {
  const cases = [
    ['plugin.json', '"name": "app-6aaf06f249cc81919ddf79aaee4b660c"', '"name": "knowz"', /existing listing/],
    ['plugin.json', '"shortDescription": "Search', '"shortDescription": "Always search', /shortDescription/],
    ['plugin.json', 'https://knowz.io/support', 'http://knowz.io/support', /supportURL/],
    ['plugin.json', '"tools_triggered": "list_vaults"', '"tools_triggered": ""', /positive\[0\]\.tools_triggered/],
    ['plugin.json', '"negative": [', '"negative": [], "unused": [', /negative: exactly 3/],
    ['mcp.json', '/mcp"', '/mcp", "extensions": {}', /sign-in settings/],
    ['skills/knowz-save/SKILL.md', '# Save to Knowz', '# Save to knowz-secrets', /does not have/],
  ];
  for (const [file, from, to, expected] of cases) {
    const dir = copy();
    edit(dir, file, from, to);
    assert.match(problems(dir).join('\n'), expected);
  }
  const dir = copy();
  writeFileSync(join(dir, 'skills/knowz-save/run.mjs'), '');
  assert.match(problems(dir).join('\n'), /not allowed/);
});
