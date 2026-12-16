// Optional local memory watcher. No Knowz credentials, network or tool payloads.
// Requires Node 22.13+ with node:sqlite. Keep the Codex distribution in sync.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync,
  readdirSync, readFileSync, realpathSync, watch,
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
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > maxSize) return;
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = fstatSync(fd);
    if (stat.ino !== before.ino || stat.dev !== before.dev || !before.isFile() ||
        before.nlink !== 1 || before.size > maxSize) return;
    const text = readFileSync(fd, 'utf8');
    const after = fstatSync(fd);
    if (before.mtimeMs !== after.mtimeMs || before.size !== after.size) throw Error('File changed during scan');
    return text.replace(/\r\n/g, '\n');
  } finally {
    closeSync(fd);
  }
}

function snapshot(changed) {
  if (realpathSync(dir) !== dir) throw Error('Memory directory changed');
  const files = readdirSync(dir).filter(name => !name.startsWith('.') && name.endsWith('.md'));
  if (files.length > 512) throw Error('Select a smaller project memory folder');
  const titles = new Map();
  if (files.includes('MEMORY.md')) {
    const index = read('MEMORY.md') ?? '';
    for (const [, title, file] of index.matchAll(/\[([^\]\n]+)\]\((?:\.\/)?([^/)\n]+\.md)\)/g)) {
      titles.set(file, title.trim());
    }
  }
  const notes = new Map();
  for (const file of files) {
    if (file === 'MEMORY.md' || (changed && !changed.has(file))) continue;
    const text = read(file);
    if (!text) continue;
    const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
    if (text.startsWith('---') && !header) continue;
    if (header) {
      const types = [...header[1].matchAll(/^[ \t]*type:[ \t]*(.+)$/gm)];
      if (types.length !== 1 || !['project', 'reference'].includes(types[0][1].trim())) continue;
    }
    const body = text.slice(header?.[0].length ?? 0).trim();
    if (!body) continue;
    const title = titles.get(file) || file.slice(0, -3);
    notes.set(file, { title, body, content: hash(body), digest: hash(JSON.stringify([title, body])) });
  }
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
  const rows = db.prepare('SELECT * FROM notes WHERE base IS NOT seen ORDER BY file').all();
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
    const revision = hash(JSON.stringify([dir, old?.file, row.file, old?.base ?? row.base, row.seen]));
    return { change, file: row.file, from: old?.file, revision };
  });
}

function scan(action, revision, changed) {
  return transaction(() => {
    const { scanned, failed } = state();
    const first = !scanned;
    // After a failed or missed pass the next successful scan must be complete.
    if (first || failed) changed = undefined;
    const notes = snapshot(changed);
    const upsert = db.prepare(`INSERT INTO notes(file, seen, content) VALUES(?, ?, ?)
      ON CONFLICT(file) DO UPDATE SET seen=excluded.seen, content=excluded.content
      WHERE seen IS NOT excluded.seen`);
    const missing = db.prepare('UPDATE notes SET seen=NULL, content=NULL WHERE file=?');
    const candidates = changed ?? db.prepare('SELECT file FROM notes WHERE seen IS NOT NULL').all().map(row => row.file);
    for (const file of candidates) {
      if (!notes.has(file)) missing.run(file);
    }
    for (const [file, note] of notes) upsert.run(file, note.digest, note.content);
    if (first) db.exec('UPDATE notes SET base=seen, original=content');
    db.exec('DELETE FROM notes WHERE base IS NULL AND seen IS NULL');
    db.prepare('UPDATE state SET scanned=?, failed=0').run(Date.now());
    if (action === 'watch') return;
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
    return { pending: pending().length, tracked: notes.size };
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
    lastScan: row.scanned, scanFailed: !!row.failed, pending: pending().length };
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
  let watcher, timer, poll, tick, stopped = false;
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
        scan('watch', undefined, fullScan ? undefined : dirty);
        fullScan = false;
        dirty.clear();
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
    CREATE TABLE IF NOT EXISTS notes(file TEXT PRIMARY KEY, base TEXT, original TEXT, seen TEXT, content TEXT);`);
  if (command === 'watch') return worker(positionals[0]);
  if (command === 'resume') return void start(true);
  if (command === 'start') return emit(start(false));
  if (command === 'stop') db.exec('UPDATE state SET enabled=0');
  if (command === 'status' || command === 'stop') return emit(status());
  if (command === 'list') return emit(pending());
  const result = scan(command, positionals[0]);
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
