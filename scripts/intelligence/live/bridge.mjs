// Disposable QA-only wrapper. The project, CLI profile and vault are host inputs.
import { appendFileSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
const dir = realpathSync(process.argv[2]),
  parent = dirname(dir);
if (
  dirname(parent) !== realpathSync(tmpdir()) ||
  !/^knowz-relay-\w+$/.test(basename(parent)) ||
  statSync(parent).mode & 0o077 ||
  statSync(parent).uid !== process.getuid() ||
  !/^\w+-[12]-(checked|offline)$/.test(basename(dir))
)
  throw Error('Invalid run');
const { binding } = JSON.parse(readFileSync(join(dir, 'ready.json')));
if (!/^decision-lab-trial-[a-z0-9]+$/.test(binding.profile)) throw Error('Expected isolated lab');
process.chdir(join(dir, 'project'));
for (const key of Object.keys(process.env)) if (key.startsWith('KNOWZ_')) delete process.env[key];
process.env.HOME = process.env.USERPROFILE = join(dir, 'home');
process.env.KNOWZ_CONFIG_DIR = binding.config;
process.env.PATH = readFileSync(join(dir, 'cli-path'), 'utf8');
const { serve } = await import('../../../knowz/skills/knowz-auto/scripts/reviewed-server.mjs');
await serve({
  ...binding,
  project: process.cwd(),
  onRead: (event) => appendFileSync(join(dir, 'calls.jsonl'), JSON.stringify(event) + '\n'),
});
