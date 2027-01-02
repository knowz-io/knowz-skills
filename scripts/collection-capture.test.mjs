import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const path of [
  'knowz/skills/knowz',
  'plugins/knowz/skills/knowz-save',
  'antigravity/knowz/skills/knowz-save',
  'mcp-skills/skills/knowz-vault-capture',
]) {
  test(path + ' guides maintainers of file collections', () => {
    const skill = readFileSync(new URL('../' + path + '/SKILL.md', import.meta.url), 'utf8');
    for (const term of ['one knowledge item', 'multiple attachments', 'attach_files', 'fileRecordIds', 'access', 'verify']) {
      assert.ok(skill.includes(term), 'missing ' + term);
    }
  });
}
