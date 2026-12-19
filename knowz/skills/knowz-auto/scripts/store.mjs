// Optional reads must never enter CLI store initialization or journal recovery.
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, readSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

function fail(status) {
  throw Object.assign(Error('Local store unavailable'), { storeStatus: status });
}
export function storeStatus(error) {
  if (error.storeStatus) return error.storeStatus;
  if (error.code === 'EACCES' || error.code === 'EPERM') return 'denied';
  const code = error.errcode & 255;
  if (code === 5 || code === 6) return 'busy';
  if (code === 11 || code === 26) return 'corrupt';
  if (code === 1) return 'incompatible';
  return 'unavailable';
}

const stat = path => lstatSync(path, { throwIfNoEntry: false, bigint: true });
function regular(info) {
  if (!info.isFile() || info.nlink !== 1n) fail('unsafe-store');
}
export function localStore(profile) {
  const root = process.env.KNOWZ_CONFIG_DIR ?? join(homedir(), '.knowz');
  if (!isAbsolute(root)) fail('unsafe-store');
  const dir = stat(root);
  if (!dir) fail('missing-profile');
  if (!dir.isDirectory()) fail('unsafe-store');
  const base = realpathSync(root);
  const config = join(base, 'config.json');
  const info = stat(config);
  let settings;
  if (info) {
    regular(info);
    if (info.size > 1048576n) fail('incompatible');
    settings = JSON.parse(readFileSync(config, 'utf8'));
  }
  profile ??= process.env.KNOWZ_PROFILE ?? settings?.activeProfile;
  if (typeof profile !== 'string' || !/^[\w][\w.-]{0,127}$/.test(profile)) fail('missing-profile');
  const folder = join(base, 'local');
  const local = stat(folder);
  if (local && !local.isDirectory()) fail('unsafe-store');
  const file = join(folder, profile + '.db');
  if (!stat(file)) {
    const configured = settings?.activeProfile === profile || Object.hasOwn(settings?.profiles ?? {}, profile);
    fail(configured ? 'missing-store' : 'missing-profile');
  }
  return file;
}

function inspect(file) {
  if (!stat(dirname(file))?.isDirectory() || realpathSync(dirname(file)) !== dirname(file)) fail('unsafe-store');
  const info = stat(file);
  if (!info) fail('missing-store');
  regular(info);
  if (['-wal', '-shm', '-journal'].some(suffix => stat(file + suffix))) fail('busy');
  return info;
}
function same(a, b) {
  if (a.dev !== b.dev || a.ino !== b.ino || a.size !== b.size || a.ctimeNs !== b.ctimeNs) fail('busy');
}

export async function readStore(file, query) {
  const { DatabaseSync } = await import('node:sqlite');
  const before = inspect(file);
  const header = Buffer.alloc(20);
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    same(before, fstatSync(fd, { bigint: true }));
    if (readSync(fd, header, 0, header.length, 0) !== header.length ||
        header.toString('latin1', 0, 16) !== 'SQLite format 3\0') fail('corrupt');
  } finally { closeSync(fd); }

  // SQLite can create -wal and -shm even with readOnly. Use immutable only
  // for a checkpointed WAL file. Keep normal locking for rollback databases.
  const wal = header[18] === 2 || header[19] === 2;
  const db = new DatabaseSync(wal ? pathToFileURL(file).href + '?immutable=1' : file, { readOnly: true });
  try {
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=10; BEGIN');
    if (db.prepare("SELECT value FROM meta WHERE key='schemaVersion'").get()?.value !== '8') fail('incompatible');
    const result = query(db);
    same(before, inspect(file));
    return result;
  } finally { db.close(); }
}
