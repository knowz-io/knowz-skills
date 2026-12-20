// Test harness sets a synthetic home and working directory before starting
// the packaged stdio handler. Neither can be set through MCP messages.
import { appendFileSync, realpathSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { binding } from './fixture.mjs';
const root = realpathSync(process.argv[2]);
if (!basename(root).startsWith('knowz-intelligence-') || dirname(root) !== realpathSync(tmpdir()))
  throw Error('Invalid test root');
process.chdir(join(root, 'project'));
process.env.HOME = process.env.USERPROFILE = join(root, 'home');
process.env.KNOWZ_CONFIG_DIR = join(root, 'home/.knowz');
const { serve } = await import('../../knowz/skills/knowz-auto/scripts/reviewed-server.mjs');
await serve({
  ...binding,
  project: process.cwd(),
  onRead: (event) => appendFileSync(join(root, 'calls.jsonl'), JSON.stringify(event) + '\n'),
});
