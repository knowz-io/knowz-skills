// Keep the read policy consistent across both plugin directories and OpenBot.
// Leave the separately verified CLI release inventory intact.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const guide = readFileSync(new URL('research-guidance.md', import.meta.url), 'utf8').trim();
for (const name of [
  'knowz/skills/knowz',
  'knowz/skills/knowz-auto',
  'knowz/skills/knowz-cli',
  ...['search', 'ask', 'browse', 'setup', 'auto', 'cli'].map(
    (id) => 'plugins/knowz/skills/knowz-' + id,
  ),
  'openbot/knowz-lookup',
]) {
  const path = new URL(name + '/SKILL.md', root);
  const before = readFileSync(path, 'utf8');
  const section = /<!-- research:start -->[\s\S]*?<!-- research:end -->/;
  if (!section.test(before)) throw Error('Missing research section in ' + path);
  const body =
    name === 'plugins/knowz/skills/knowz-cli'
      ? guide
          .replaceAll('knowz search', 'knowz_cmd search')
          .replaceAll('knowz hybrid', 'knowz_cmd hybrid')
      : guide;
  const after = before.replace(
    section,
    () => '<!-- research:start -->\n' + body + '\n<!-- research:end -->',
  );
  if (after === before) continue;
  if (process.argv.includes('--check')) throw Error('Stale research guidance in ' + path);
  writeFileSync(path, after);
}
