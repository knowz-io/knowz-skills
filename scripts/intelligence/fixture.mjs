// Synthetic profile factory. Never read or write an installed profile.
import { realpathSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const helpers = fileURLToPath(new URL('../../knowz/skills/knowz-auto/scripts/', import.meta.url));
export const binding = { mode: 'reviewed', profile: 'demo', vault: 'aa000000-0000-0000-0000-000000000001' };
export function setup(text, size = 0) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'knowz-intelligence-')));
  const home = join(root, 'home'),
    config = join(home, '.knowz'),
    cwd = join(root, 'project');
  const env = { HOME: home, USERPROFILE: home, KNOWZ_CONFIG_DIR: config, PATH: '', NODE_NO_WARNINGS: '1' };
  mkdirSync(cwd);
  mkdirSync(join(config, 'local'), { recursive: true });
  const db = new DatabaseSync(join(config, 'local/demo.db'));
  db.exec(
    "CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT); INSERT INTO meta VALUES ('schemaVersion','8'); CREATE TABLE items(id TEXT PRIMARY KEY,vault_id TEXT,title TEXT,content TEXT,sync_state TEXT)",
  );
  if (size)
    db.exec(
      'WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<' +
        Number(size) +
        ") INSERT INTO items SELECT i,'other','unrelated','foreign body','synced' FROM n",
    );
  db.prepare("INSERT INTO items VALUES ('one',?,'Current operating rule',?,'synced')").run(
    binding.vault,
    text,
  );
  const cli = (script, args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(helpers, script), ...args], {
        env,
        cwd,
        encoding: 'utf8',
        timeout: 5000,
      }),
    );
  function approve() {
    const args = ['--profile', binding.profile, '--vault', binding.vault, 'one'];
    const { digest } = cli('guidance.mjs', ['review', ...args]);
    cli('guidance.mjs', ['approve', '--reviewed', digest, ...args]);
  }
  return {
    root,
    cwd,
    env,
    home,
    db,
    approve,
    cli,
    close() {
      db.close();
      rmSync(root, { force: true, recursive: true });
    },
  };
}
