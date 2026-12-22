// Local, owner-curated parameters only. Never fall back to this store for checked records.
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { constants, openSync, closeSync, lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';

export const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function check(condition, message = 'Invalid or unavailable local selection') {
  if (!condition) throw Error(message);
}
export const exact = (o, fields) =>
  o &&
  typeof o === 'object' &&
  !Array.isArray(o) &&
  Object.keys(o).sort().join(' ') === fields.split(' ').sort().join(' ') &&
  fields.split(' ').every((k) => Object.hasOwn(o, k));
const slug = (s) => typeof s === 'string' && /^[a-z][a-z0-9-]{0,36}$/.test(s);
const list = (v, max) => Array.isArray(v) && v.length <= max && new Set(v).size === v.length;
const clients = (v) => list(v, 2) && v.every((c) => ['claude', 'codex'].includes(c));
export const epoch = () => Math.floor(Date.now() / 1000);
const week = 7 * 86400;
export function directory(dir, ownerOnly = false) {
  check(isAbsolute(dir) && realpathSync(dir) === dir && dir !== sep);
  const stat = lstatSync(dir, { bigint: true });
  check(stat.isDirectory());
  if (ownerOnly)
    check(
      stat.uid === BigInt(process.getuid()) && !(stat.mode & 0o077n),
      'Use a private directory owned by this user (0700)',
    );
  return [dir, String(stat.dev), String(stat.ino)];
}
export function binding(config, dir) {
  check(exact(config, 'project identity vault roots observe retain share topics'));
  const { project, identity, vault, roots, observe, retain, share, topics } = config;
  check(
    [project, identity, vault].every(slug) &&
      clients(observe) &&
      clients(share) &&
      typeof retain === 'boolean' &&
      list(roots, 16) &&
      roots.length &&
      list(topics, 32) &&
      topics.length,
  );
  const ids = new Set();
  for (const t of topics) {
    check(
      (exact(t, 'id phrases fields authority') ||
        exact(t, 'id phrases fields authority template')) &&
        slug(t.id) &&
        !ids.has(t.id),
    );
    ids.add(t.id);
    check(
      ['advisory', 'owner'].includes(t.authority) &&
        list(t.phrases, 8) &&
        t.phrases.length &&
        t.phrases.every((p) => typeof p === 'string' && /^[a-z][a-z0-9 -]{2,47}$/.test(p)),
    );
    check(
      list(t.fields, 6) &&
        t.fields.length &&
        t.fields.every(
          (f) =>
            typeof f === 'string' &&
            /^[a-z][a-zA-Z0-9_]{0,31}$/.test(f) &&
            !['constructor', 'prototype'].includes(f),
        ),
    );
    if (Object.hasOwn(t, 'template')) compileTemplate(t);
  }
  const projects = roots.map((root) => {
    check(!((dir + sep).startsWith(root + sep) || (root + sep).startsWith(dir + sep)));
    return directory(root);
  });
  return { config, projects, destination: directory(dir, true) };
}

// The owner chooses a sentence shape, never a regex. Require whitespace-delimited
// placeholders, bounded captures and a literal anchor. Ambiguity yields no draft.
function compileTemplate(topic) {
  const shape = topic.template;
  check(
    typeof shape === 'string' && shape.length <= 240 && /^[a-zA-Z][a-zA-Z0-9 ,.'{}_-]+$/.test(shape),
  );
  const keys = [];
  const pattern = shape
    .split(' ')
    .map((word) => {
      const m = /^\{([A-Za-z0-9_]+)\}(\.?)$/.exec(word);
      if (!m) {
        check(!/[{}]/.test(word));
        return word.replaceAll('.', '\\.');
      }
      keys.push(m[1]);
      return '([A-Za-z0-9_:/-]{1,48})' + (m[2] ? '\\.' : '');
    })
    .join(' ');
  check([...keys].sort().join(' ') === [...topic.fields].sort().join(' '));
  return { regex: new RegExp('^' + pattern + '$', 'i'), keys };
}

// Values are closed types. A prompt or note never supplies prose, labels, instructions or commands.
function scalar(v) {
  if (typeof v === 'boolean' || Number.isSafeInteger(v)) return v;
  check(typeof v === 'string' && v.length <= 48);
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)) return v;
  check(/^(?:UTC|[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?)$/.test(v));
  return new Intl.DateTimeFormat('en', { timeZone: v }).resolvedOptions().timeZone;
}
export function parameters(topic, values) {
  check(topic && exact(values, topic.fields.join(' ')));
  return Object.fromEntries(topic.fields.map((f) => [f, scalar(values[f])]));
}
function typedFact(topic, entries) {
  if (!topic || entries.length !== topic.fields.length) return;
  try {
    const data = Object.fromEntries(
      entries.map(([key, value]) => [
        key,
        /^(?:-?(?:0|[1-9]\d*)|true|false)$/.test(value) ? JSON.parse(value) : value,
      ]),
    );
    return { id: topic.id, values: parameters(topic, data) };
  } catch {
    return;
  }
}

// An owner-selected sentence shape can be used for just one native import.
export function nativeTemplate(config, id, template) {
  const original = config.topics.find((t) => t.id === id);
  check(original);
  const topic = { ...original, template };
  compileTemplate(topic);
  return { topics: [topic] };
}
export function parseLine(config, text) {
  if (typeof text !== 'string' || text.length > 512) return;
  const line = text.trim();
  const m = /^Project decision: ([a-z0-9-]+) (.+)$/.exec(line);
  if (m) {
    const pairs = m[2].split(' ');
    if (!pairs.every((pair) => /^[a-zA-Z0-9_]+=[A-Za-z0-9_:/-]+$/.test(pair))) return;
    return typedFact(
      config.topics.find((t) => t.id === m[1]),
      pairs.map((pair) => pair.split('=')),
    );
  }
  const candidates = [];
  for (const t of config.topics) {
    if (!t.template) continue;
    const { regex, keys } = compileTemplate(t);
    const match = regex.exec(line);
    if (match)
      candidates.push(
        typedFact(
          t,
          keys.map((k, i) => [k, match[i + 1]]),
        ),
      );
  }
  if (candidates.length === 1) return candidates[0];
}
export function store(dir, mode = 'read') {
  directory(dir, true);
  const file = join(dir, 'decisions.db');
  if (mode === 'new') {
    const fd = openSync(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
    closeSync(fd);
  }
  const s = lstatSync(file);
  check(s.isFile() && s.nlink === 1 && s.uid === process.getuid() && !(s.mode & 0o077));
  const db = new DatabaseSync(file, { readOnly: mode === 'read' });
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=120;');
  if (mode === 'new')
    db.exec(`
    CREATE TABLE setup (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL, enabled INTEGER NOT NULL);
    CREATE TABLE heads (id TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE TABLE drafts (token TEXT PRIMARY KEY, json TEXT NOT NULL);
    CREATE TABLE seen (fingerprint TEXT PRIMARY KEY);
  `);
  return db;
}
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
export function settings(db, dir) {
  const row = db.prepare('SELECT * FROM setup WHERE id=1').get();
  const scope = JSON.parse(row.json);
  check(digest(directory(dir, true)) === digest(scope.destination));
  return { ...scope, enabled: !!row.enabled, key: digest(scope) };
}
export const heads = (db) =>
  db
    .prepare('SELECT json FROM heads ORDER BY id')
    .all()
    .map((r) => JSON.parse(r.json));
export const drafts = (db) =>
  db
    .prepare('SELECT token,json FROM drafts ORDER BY token')
    .all()
    .map(({ token, json }) => ({ token, ...JSON.parse(json) }));
const fingerprint = ({ id, values }) => digest([id, values]);
export function propose(db, config, fact, source, correction = false) {
  const topic = config.topics.find((t) => t.id === fact.id);
  const values = parameters(topic, fact.values);
  const current = heads(db).find((r) => r.id === topic.id);
  const seen = db.prepare('SELECT 1 FROM seen WHERE fingerprint=?').get(fingerprint(fact));
  if (
    seen &&
    (!correction ||
      (current?.values && current.expires > epoch() && fingerprint(current) === fingerprint(fact)))
  ) {
    return { status: 'duplicate' };
  }
  const draft = { id: topic.id, base: current?.revision ?? 0, values, source };
  const token = digest(draft);
  const pending = drafts(db);
  if (pending.some((d) => fingerprint(d) === fingerprint(draft))) return { status: 'duplicate' };
  check(pending.length < 64, 'Review or dismiss pending drafts first');
  db.prepare('INSERT OR IGNORE INTO drafts VALUES (?,?)').run(token, JSON.stringify(draft));
  return { status: 'pending', token };
}
export function review(db, scope, token, withdraw = false) {
  const draft = withdraw ? null : drafts(db).find((r) => r.token === token);
  const id = withdraw ? token : draft?.id;
  const topic = scope.config.topics.find((t) => t.id === id);
  const previous = heads(db).find((r) => r.id === id) ?? null;
  const base = previous?.revision ?? 0;
  check(
    topic && (withdraw ? previous?.state === 'approved' : draft?.base === base),
    'Selection changed or unavailable. Review the current revision.',
  );
  const record = {
    id,
    revision: base + 1,
    state: withdraw ? 'withdrawn' : 'approved',
    source: withdraw ? { kind: 'owner' } : draft.source,
    ...(withdraw ? {} : { values: parameters(topic, draft.values) }),
  };
  const alternatives = drafts(db).filter((row) => row.id === id && row.token !== token);
  const preview = { scope, previous, record, alternatives, validSeconds: withdraw ? 0 : week };
  return { preview, digest: digest([token, preview]) };
}
export function commit(db, scope, token, withdraw, reviewed) {
  const { preview, digest: expected } = review(db, scope, token, withdraw);
  check(reviewed === expected, 'Review digest or destination changed');
  const now = epoch();
  const record = { ...preview.record, at: now, expires: withdraw ? null : now + week };
  if (!withdraw) db.prepare('INSERT OR IGNORE INTO seen VALUES (?)').run(fingerprint(record));
  db.prepare('INSERT OR REPLACE INTO heads VALUES (?,?)').run(record.id, JSON.stringify(record));
  for (const draft of drafts(db)) {
    if (draft.id === record.id) db.prepare('DELETE FROM drafts WHERE token=?').run(draft.token);
  }
  return record;
}
