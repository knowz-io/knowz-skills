// Experimental fast path for a locally approved policy. No writes or extensions.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { lstatSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registry, local, dir, decision } from './store.mjs';
import { cases } from '../cases.mjs';
export const digest = (body) => createHash('sha256').update(body.trim()).digest('hex');
export function readApproved(file, reg, approved, key, now = Date.now()) {
  const id = reg.items?.[key],
    entry = approved.entries?.[key];
  if (
    !id ||
    !reg.vault ||
    reg.vault !== approved.vault ||
    id !== entry?.id ||
    !Number.isSafeInteger(reg.revision) ||
    reg.revision !== approved.revision ||
    !Number.isSafeInteger(approved.expires) ||
    approved.expires <= now ||
    !Number.isFinite(now)
  )
    return null;
  let db;
  try {
    if (!lstatSync(file).isFile()) return null;
    db = new DatabaseSync(file, { readOnly: true });
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=10; BEGIN');
    if (db.prepare("SELECT value FROM meta WHERE key='schemaVersion'").get()?.value !== '8') return null;
    const row = db
      .prepare(
        "SELECT id,vault_id AS vaultId,content FROM items WHERE vault_id=? AND id=? AND sync_state='synced' AND length(CAST(content AS BLOB)) BETWEEN 1 AND 4096",
      )
      .get(reg.vault, id);
    return row && digest(row.content) === entry.digest ? row : null;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reg = registry(),
    entries = {};
  if (reg.revision !== 2) throw Error('Need synchronized replica');
  for (const c of cases) {
    const id = reg.items[c.key],
      row = local('replica', reg.vault, 'local', 'show', id, '--content');
    if (row.vaultId !== reg.vault || row.id !== id || row.content.trim() !== decision(c, reg.revision))
      throw Error('Review failed');
    entries[c.key] = { id, digest: digest(row.content) };
  }
  writeFileSync(
    join(dir, 'approved.json'),
    JSON.stringify({ entries, vault: reg.vault, revision: reg.revision, expires: Date.now() + 3600000 }),
    { flag: 'wx', mode: 0o600 },
  );
}
