import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

for (const path of [
  'knowz/skills/knowz',
  'knowz/skills/knowz-cli',
  'knowz/skills/knowz-auto',
  ...['search', 'ask', 'browse', 'auto', 'cli', 'setup'].map(
    (name) => 'plugins/knowz/skills/knowz-' + name,
  ),
  'openbot/knowz-lookup',
]) {
  test('authorized discovery and scope rules in ' + path, () => {
    const text = read(path + '/SKILL.md');
    assert.match(text, /--research --explain --json/);
    assert.match(text, /--configured/);
    assert.match(text, /missing binding is not a connection failure/i);
    assert.match(text, /consent/);
    assert.match(text, /search_knowledge/);
    assert.match(text, /includeChildVaults/);
    assert.doesNotMatch(
      text,
      /another one whose vault list|whichever one works|ensure `whoami` succeeds|If configuration or authorization is unavailable, stop/,
    );
  });
}

for (const name of ['ask', 'search', 'browse', 'setup']) {
  test('MCP-only discovery in Antigravity and Gemini ' + name, () => {
    const text = read('antigravity/knowz/skills/knowz-' + name + '/SKILL.md');
    assert.match(text, /without .*vaultId/);
    assert.match(text, /includeChildVaults/);
    assert.match(text, /offline/);
  });
}

test('bare questions use search and hosted synthesis stays deliberate', () => {
  for (const path of ['knowz/skills/knowz', 'knowz/skills/knowz-auto', 'knowz/skills/knowz-cli',
    'openbot/knowz-lookup', ...['ask','search','auto','cli','setup','browse'].map(name => 'plugins/knowz/skills/knowz-' + name),
    'antigravity/knowz/skills/knowz-ask','antigravity/knowz/skills/knowz-search']) {
    const text = read(path + '/SKILL.md');
    assert.match(text, /Default to Search even for questions/, path);
    assert.match(text, /server-side synthesis/, path);
    assert.match(text, /round trips/, path);
    assert.doesNotMatch(text, /one .*ask_question.* per vault|bare question.*\| `ask`|with the user's question\. Pass/);
  }
});
