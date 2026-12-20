// Optional local memory watcher. No Knowz credentials, network or tool payloads.
// Requires Node 22.13+ with node:sqlite. Keep the Codex distribution in sync.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync,
  readdirSync, readSync, realpathSync, watch,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const hash = text => createHash('sha256').update(text).digest('hex');
const emit = value => console.log(JSON.stringify(value));
const maxSize = 128 * 1024;
const leaseMs = 90000;
const command = process.argv[2];
let db, dir;

// Use only top-level ordinary files. Don't follow editor symlinks, read hard
// links or ingest an entire personal memory tree through the index.
function read(name) {
  const path = join(dir, name);
  let fd;
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink !== 1) return { reason: 'unsafe' };
    if (stat.size > maxSize) return { reason: 'oversized' };
    if (!(stat.mode & 0o444)) return { reason: 'unreadable' };
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const before = fstatSync(fd);
    if (stat.ino !== before.ino || stat.dev !== before.dev || !before.isFile() ||
        before.nlink !== 1 || before.size > maxSize) return { reason: 'unstable' };
    // A concurrent append must never turn a bounded read into an unlimited one.
    const bytes = Buffer.allocUnsafe(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset);
      if (!count) return { reason: 'unstable' };
      offset += count;
    }
    const after = lstatSync(path);
    if (before.ino !== after.ino || before.dev !== after.dev || before.ctimeMs !== after.ctimeMs ||
        before.mtimeMs !== after.mtimeMs || before.size !== after.size || after.nlink !== 1) {
      return { reason: 'unstable' };
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: text.replace(/\r\n/g, '\n') };
  } catch (error) {
    // The directory entry vanished after enumeration. Confirm on a later pass.
    return { reason: error.code === 'ENOENT' ? 'missing' : 'unreadable' };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function inspect(file, titles, selected) {
  const { text, reason } = read(file);
  if (reason) return { reason };
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (text.startsWith('---') && !header) return { reason: 'excluded' };
  if (header) {
    const types = [...header[1].matchAll(/^[ \t]*type:[ \t]*(.+)$/gm)];
    if (types.length !== 1 || !['project', 'reference'].includes(types[0][1].trim())) {
      return { reason: 'excluded' };
    }
  }
  const body = text.slice(header?.[0].length ?? 0).trim();
  if (!body) return { reason: 'empty' };
  const title = titles.get(file) || file.slice(0, -3);
  const note = { content: hash(body), digest: hash(JSON.stringify([title, body])) };
  // The worker retains only hashes, even during a full 512-file sweep.
  return file === selected ? { ...note, title, body } : note;
}

function snapshot(changed, selected) {
  if (realpathSync(dir) !== dir) throw Error('Memory directory changed');
  const files = readdirSync(dir).filter(name => !name.startsWith('.') && name.endsWith('.md'));
  if (files.length > 512) throw Error('Select a smaller project memory folder');
  const titles = new Map();
  if (files.includes('MEMORY.md')) {
    const { text: index, reason } = read('MEMORY.md');
    if (reason) throw Error('Memory index unavailable: ' + reason);
    for (const [, title, file] of index.matchAll(/\[([^\[\]\n]+)\]\((?:\.\/)?([^/)\n]+\.md)\)/g)) {
      titles.set(file, title.trim());
    }
  }
  const notes = new Map();
  for (const file of files) {
    if (file === 'MEMORY.md' || (changed && !changed.has(file))) continue;
    notes.set(file, inspect(file, titles, selected));
  }
  if (realpathSync(dir) !== dir) throw Error('Memory directory changed');
  return notes;
}

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function state() {
  return db.prepare('SELECT * FROM state').get();
}

// Diff the last acknowledged baseline against the latest snapshot. This also
// heals missed events, offline edits, and reversions without an append-only log.
function pending() {
  const rows = db.prepare('SELECT * FROM notes WHERE hold IS NULL AND base IS NOT seen ORDER BY file').all();
  const additions = rows.filter(r => !r.base);
  const removals = rows.filter(r => !r.seen);
  const moves = new Map();
  for (const old of removals) {
    const matches = additions.filter(r => r.content === old.original);
    if (matches.length === 1 && removals.filter(r => r.original === old.original).length === 1) {
      moves.set(matches[0].file, old);
    }
  }
  const moved = new Set(moves.values());
  return rows.filter(r => !moved.has(r)).map(row => {
    const old = moves.get(row.file);
    const change = old ? 'renamed' : !row.base ? 'added' : !row.seen ? 'removed' : 'modified';
    const identity = [dir, old?.file, row.file, old?.base ?? row.base, row.seen];
    // Preserve pre-upgrade revisions until the next transition. New observations
    // invalidate an old approval even if identical bytes reappear after a hold.
    if (old?.generation || row.generation) identity.push(old?.generation, row.generation);
    const revision = hash(JSON.stringify(identity));
    return { change, file: row.file, from: old?.file, revision };
  });
}

function scan(action, revision, changed, token) {
  return transaction(() => {
    const row = state();
    if (action === 'watch' && (!row.enabled || row.token !== token)) return;
    const { scanned, failed } = row;
    const first = !scanned;
    // After a failed or missed pass the next successful scan must be complete.
    if (first || failed) changed = undefined;
    const selected = action === 'show' ? pending().find(r => r.revision === revision)?.file : undefined;
    const notes = snapshot(changed, selected);
    const upsert = db.prepare(`INSERT INTO notes(file, seen, content, generation) VALUES(?, ?, ?, ?)
      ON CONFLICT(file) DO UPDATE SET seen=excluded.seen, content=excluded.content,
        generation=excluded.generation, hold=NULL WHERE seen IS NOT excluded.seen`);
    // Only already tracked files can be held. Don't record the names of new
    // personal, excluded or unreadable notes. Leave acknowledged hashes intact.
    const hold = db.prepare(`UPDATE notes SET hold=?, seen=NULL, content=NULL, generation=?
      WHERE file=? AND hold IS NOT ?`);
    const missing = db.prepare(`UPDATE notes SET seen=NULL, content=NULL, hold=NULL, generation=?
      WHERE file=? AND (seen IS NOT NULL OR hold IS NOT NULL)`);
    const candidates = changed ?? db.prepare('SELECT file FROM notes WHERE seen IS NOT NULL OR hold IS NOT NULL').all().map(row => row.file);
    const confirm = [];
    for (const file of candidates) {
      if (notes.has(file)) continue;
      // A worker may observe the gap between an editor unlink and replacement.
      // Defer until a second observation. A manual full scan is itself confirmation.
      if (action === 'watch' && hold.run('missing', randomUUID(), file, 'missing').changes) {
        confirm.push(file);
      } else {
        missing.run(randomUUID(), file);
      }
    }
    for (const [file, note] of notes) {
      if (note.reason) hold.run(note.reason, randomUUID(), file, note.reason);
      else upsert.run(file, note.digest, note.content, randomUUID());
    }
    if (first) db.exec('UPDATE notes SET base=seen, original=content');
    db.exec('DELETE FROM notes WHERE base IS NULL AND seen IS NULL AND hold IS NULL');
    db.prepare('UPDATE state SET scanned=?, failed=0').run(Date.now());
    if (action === 'watch') return confirm;
    if (action === 'show' || action === 'ack') {
      const item = pending().find(r => r.revision === revision);
      if (!item) return { stale: true };
      if (action === 'show') {
        const note = notes.get(item.file);
        return { ...item, title: note?.title, body: note?.body };
      }
      const forget = db.prepare('DELETE FROM notes WHERE file=?');
      if (item.from) forget.run(item.from);
      if (item.change === 'removed') forget.run(item.file);
      else db.prepare('UPDATE notes SET base=seen, original=content WHERE file=?').run(item.file);
    }
    const issues = db.prepare('SELECT file, hold AS reason FROM notes WHERE hold IS NOT NULL ORDER BY file').all();
    return { pending: pending().length, tracked: db.prepare('SELECT count(*) AS n FROM notes WHERE seen IS NOT NULL').get().n,
      held: issues.length, issues };
  });
}

// Test liveness without sending a signal. Never terminate a PID from disk.
function running(row) {
  if (!row.pid || row.heartbeat < Date.now() - leaseMs) return false;
  try {
    process.kill(row.pid, 0);
    return true;
  } catch {
    return false;
  }
}

function status() {
  const row = state();
  return { enabled: !!row.enabled, running: running(row),
    lastScan: row.scanned, scanFailed: !!row.failed, pending: pending().length,
    held: db.prepare('SELECT count(*) AS n FROM notes WHERE hold IS NOT NULL').get().n };
}

function launch(args) {
  const child = spawn(process.execPath, [process.argv[1], ...args], {
    detached: true, stdio: 'ignore', cwd: homedir(),
    env: { HOME: homedir(), USERPROFILE: homedir(), SystemRoot: process.env.SystemRoot },
  });
  child.on('error', () => { process.exitCode = command === 'hook' ? 0 : 1; });
  child.unref();
}

function start(hook) {
  const token = randomUUID();
  const claimed = transaction(() => {
    const row = state();
    if (hook && !row.enabled) return false;
    if (row.enabled && (running(row) || (!row.pid && row.claimed > Date.now() - 10000))) return false;
    db.prepare('UPDATE state SET enabled=1, token=?, claimed=?, pid=NULL, heartbeat=0').run(token, Date.now());
    return true;
  });
  if (!claimed) return { started: false };
  launch(['watch', '--dir', dir, token]);
  return { started: true };
}

function worker(token) {
  const renew = db.prepare('UPDATE state SET heartbeat=?, pid=? WHERE token=? AND enabled=1');
  let watcher, timer, poll, tick, confirmation, stopped = false;
  const dirty = new Set();
  let fullScan = true;
  let burstStart;
  function schedule(_, file) {
    if (stopped) return;
    if (!file || file === 'MEMORY.md') fullScan = true;
    else if (file.startsWith('.') || !file.endsWith('.md')) return;
    else if (!fullScan) dirty.add(file);
    // Bound both accumulated filenames and latency during continuous editing.
    if (dirty.size > 512) fullScan = true;
    const now = performance.now();
    burstStart ??= now;
    clearTimeout(timer);
    timer = setTimeout(reconcile, Math.min(80, Math.max(0, 400 - (now - burstStart))));
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(poll);
    clearTimeout(confirmation);
    clearInterval(tick);
    clearTimeout(timer);
    watcher?.close();
    db.prepare('UPDATE state SET heartbeat=0, claimed=0, pid=NULL WHERE token=?').run(token);
    db.close();
  }
  // A busy ledger delays this worker only. Keep its periodic repair pass alive.
  function withLedger(action) {
    if (stopped) return;
    try {
      action();
    } catch (error) {
      if (error.errcode !== 5 && error.errcode !== 6) throw error;
    }
  }
  function reconcile() {
    clearTimeout(timer);
    burstStart = undefined;
    withLedger(() => {
      if (!renew.run(Date.now(), process.pid, token).changes) return stop();
      try {
        const missing = scan('watch', undefined, fullScan ? undefined : dirty, token);
        if (!missing) return stop();
        fullScan = false;
        dirty.clear();
        if (missing.length && !confirmation) {
          confirmation = setTimeout(() => {
            confirmation = undefined;
            fullScan = true;
            reconcile();
          }, 500);
        }
      } catch {
        fullScan = true;
        db.exec('UPDATE state SET failed=1');
      }
    });
  }
  function pulse() {
    withLedger(() => {
      const row = state();
      if (!row.enabled || row.token !== token) stop();
    });
  }
  if (!token || state().token !== token || !state().enabled) return;
  try {
    watcher = watch(dir, schedule);
    watcher.on('error', () => watcher.close());
  } catch { /* periodic reconciliation remains active */ }
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  tick = setInterval(pulse, 2000);
  poll = setInterval(() => {
    fullScan = true;
    reconcile();
  }, 60000);
  reconcile();
}

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(3), options: { dir: { type: 'string' } }, allowPositionals: true,
  });
  const needsArg = ['ack', 'show', 'watch'].includes(command);
  if (!['start', 'hook', 'resume', 'watch', 'stop', 'status', 'scan', 'list', 'show', 'ack'].includes(command)
      || positionals.length !== Number(needsArg) || !isAbsolute(values.dir ?? '')) {
    throw Error('Usage: node memory.mjs start|stop|scan|status|list|show|ack|hook --dir <absolute-folder> [revision]');
  }
  // A session-start callback does not open SQLite, scan, read stdin or await a worker.
  if (command === 'hook') return launch(['resume', '--dir', values.dir]);
  process.umask(0o077);
  dir = resolve(values.dir);
  // Keep stop/status reachable if the source disappears or is replaced by a link.
  if (existsSync(dirname(dir))) dir = join(realpathSync(dirname(dir)), basename(dir));
  if (!['stop', 'status', 'list'].includes(command) &&
      (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir || dir === homedir() || dirname(dir) === dir)) {
    throw Error('Choose a project memory directory, without symlinks');
  }
  const root = join(homedir(), '.knowz', 'memory-watch');
  const file = join(root, hash(dir) + '.sqlite');
  if (command === 'resume' && !existsSync(file)) return;
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (!lstatSync(root).isDirectory() || (existsSync(file) && !lstatSync(file).isFile())) {
    throw Error('Unsafe memory state path');
  }
  const { DatabaseSync } = await import('node:sqlite');
  db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=500;
    CREATE TABLE IF NOT EXISTS state(enabled INTEGER DEFAULT 0, token TEXT, claimed INTEGER DEFAULT 0,
      pid INTEGER, heartbeat INTEGER DEFAULT 0, scanned INTEGER, failed INTEGER DEFAULT 0);
    INSERT INTO state(enabled) SELECT 0 WHERE NOT EXISTS(SELECT 1 FROM state);
    CREATE TABLE IF NOT EXISTS notes(file TEXT PRIMARY KEY, base TEXT, original TEXT, seen TEXT, content TEXT,
      hold TEXT, generation TEXT);`);
  // Additive upgrade, serialized with other launchers. Never rebuild a user's queue.
  transaction(() => {
    const columns = db.prepare('PRAGMA table_info(notes)').all().map(row => row.name);
    if (!columns.includes('hold')) db.exec('ALTER TABLE notes ADD COLUMN hold TEXT');
    if (!columns.includes('generation')) db.exec('ALTER TABLE notes ADD COLUMN generation TEXT');
  });
  if (command === 'watch') return worker(positionals[0]);
  if (command === 'resume') return void start(true);
  if (command === 'start') return emit(start(false));
  if (command === 'stop') db.exec('UPDATE state SET enabled=0');
  if (command === 'status' || command === 'stop') return emit(status());
  if (command === 'list') return emit(pending());
  let result;
  try {
    result = scan(command, positionals[0]);
  } catch (error) {
    db.exec('UPDATE state SET failed=1');
    throw error;
  }
  if (result.stale) throw Error('Stale or unknown revision. Review the current list.');
  emit(result);
}

try {
  await main();
} catch (error) {
  if (command !== 'hook') {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  if (command !== 'watch') db?.close();
}
