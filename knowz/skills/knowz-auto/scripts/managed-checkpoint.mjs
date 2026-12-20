// Private v1 metadata only. No decision text, prompt, credential or model answer.
import { DatabaseSync } from 'node:sqlite';
import { lstatSync, realpathSync, closeSync, openSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function privatePath(path, directory = false) {
  const stat = lstatSync(path);
  if (
    (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) ||
    (stat.mode & 0o077) !== 0 ||
    stat.uid !== process.getuid?.() ||
    realpathSync(path) !== path
  )
    throw Error('Private managed store required');
}

export function checkpoint(directory, scope) {
  privatePath(directory, true);
  const file = join(directory, scope + '.sqlite');
  try {
    closeSync(openSync(file, 'wx', 0o600));
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  privatePath(file);
  for (const suffix of ['-journal', '-shm', '-wal']) {
    if (existsSync(file + suffix)) privatePath(file + suffix);
  }

  const db = new DatabaseSync(file);
  try {
    db.exec(`
      PRAGMA trusted_schema=OFF;
      PRAGMA secure_delete=ON;
      PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS scope (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1), epoch TEXT,
        generation INTEGER NOT NULL, observed INTEGER NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO scope VALUES(1,NULL,0,0);
      CREATE TABLE IF NOT EXISTS positions (
        item TEXT PRIMARY KEY, revision INTEGER NOT NULL, deleted INTEGER NOT NULL,
        state TEXT NOT NULL, expiry INTEGER, cursor TEXT, deadline INTEGER
      ) STRICT;
    `);
  } catch (e) {
    db.close();
    throw e;
  }

  const current = () => db.prepare('SELECT * FROM scope').get();
  const position = (item) => db.prepare('SELECT * FROM positions WHERE item=?').get(item);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function reset(now, epoch = null) {
    // Preserve floors, including tombstones, even when dropping every continuation.
    db.exec('UPDATE positions SET cursor=NULL, deadline=NULL WHERE cursor IS NOT NULL');
    db.prepare('UPDATE scope SET epoch=?, generation=generation+1, observed=max(observed,?)').run(epoch, now);
  }
  return {
    close: () => db.close(),
    current,
    position,
    invalidate: (now) => transaction(() => reset(now)),
    // A scope generation also fences delayed snapshots whose input cursor was null.
    begin(generation, epoch, item, now, check) {
      return transaction(() => {
        const meta = current();
        check(meta.generation === generation, 'changed');
        check(now >= meta.observed, 'expired');
        const old = position(item);
        const changed = meta.epoch !== null && meta.epoch !== epoch;
        const expired = !!old?.cursor && now >= old.deadline;
        // Approval expiry removes context immediately. A still-valid continuation
        // can receive a tombstone that a fresh snapshot would never see.
        const inactive = old && !old.deleted && now >= old.expiry;
        if (changed || !meta.epoch) reset(now, epoch);
        else if (expired) {
          db.prepare('UPDATE positions SET cursor=NULL, deadline=NULL WHERE item=?').run(item);
          db.prepare('UPDATE scope SET observed=?, generation=generation+1').run(now);
        }
        return { ...current(), old: position(item), reset: changed || expired || inactive };
      });
    },
    apply(input, item, page, value, now, check) {
      transaction(() => {
        const meta = current();
        const old = position(item);
        check(
          meta.generation === input.generation &&
            meta.epoch === input.epoch &&
            old?.cursor === input.old?.cursor &&
            old?.state === input.old?.state,
          'changed',
        );
        check(now >= meta.observed, 'expired');
        db.prepare(`INSERT OR REPLACE INTO positions VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
          item,
          value.revision,
          Number(value.deleted),
          page.state,
          value.expiry,
          page.cursor,
          page.expires,
        );
        db.prepare('UPDATE scope SET observed=?, generation=generation+1').run(now);
      });
    },
  };
}
