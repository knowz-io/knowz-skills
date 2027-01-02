import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const roots = ['knowz', 'plugins/knowz', 'antigravity/knowz'];

test('all plugins teach the same private check and a bounded lookFor example', () => {
  const bodies = roots.map(root => read(root + '/skills/knowz-followup/SKILL.md').split('\n# ')[1]);
  const [body] = bodies;
  assert.ok(body);
  for (const variant of bodies) assert.equal(variant, body);
  const example = body.match(/```text\n([\s\S]+?)\n```/)?.[1];
  assert.ok(example && example.length <= 1000);
  for (const branch of ['IF ACCEPTED / DONE', 'IF STILL PENDING', 'IF REJECTED / BLOCKED']) {
    assert.ok(example.includes(branch), branch);
  }
  assert.match(example, /waiting.*\d+(?:bd|d|w)\b/);
  assert.match(body, /--outcome waiting\|done\|dismissed/);
  assert.match(body, /explicit owner approval/);
  assert.match(body, /never copy personal .*lookFor.*shared vault/i);
  assert.match(body, /403.*[Vv]iewer/);
  assert.match(body, /409.*revision.*knowz followup list/);
  assert.match(body, /itemAvailable=false.*dismissed.*delet/);
});

test('capture and session skills route dated reminders to knowz-followup', () => {
  for (const root of roots) {
    for (const skill of ['knowz-session', root === 'knowz' ? 'knowz' : 'knowz-save']) {
      assert.match(read(`${root}/skills/${skill}/SKILL.md`), /knowz-followup/);
    }
  }
});

test('reader and OpenBot only expose follow-up lookups', () => {
  const [, header, reader] = read('knowz/agents/reader.md').split(/^---$/m);
  const denied = header.match(/^disallowedTools: (.+)$/m)[1].split(/,\s*/);
  for (const prefix of ['mcp__knowz__', 'mcp__plugin_knowz_knowz__']) {
    for (const action of ['create', 'update', 'check', 'delete']) {
      const tool = prefix + action + '_follow_up';
      assert.ok(denied.includes(tool), tool);
    }
  }
  for (const body of [reader, read('openbot/knowz-lookup/SKILL.md')]) {
    assert.match(body, /get_attention_summary/);
    assert.match(body, /list_follow_ups/);
    assert.doesNotMatch(body, /(?:create|update|check|delete)_follow_up|knowz followup (?!list\b)/);
  }
});
