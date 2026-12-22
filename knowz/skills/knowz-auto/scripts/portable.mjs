// Usage and explicit enrollment in ../references/portable.md
import { constants, closeSync, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, isAbsolute } from 'node:path';
import {
  binding,
  check,
  commit,
  digest,
  drafts,
  epoch,
  heads,
  nativeTemplate,
  parseLine,
  propose,
  review,
  settings,
  store,
  transaction,
} from './portable-store.mjs';
import { decisionView, hook } from './portable-hook.mjs';

const [action, dir, ...args] = process.argv.slice(2);
const print = (result) => {
  if (result !== undefined) console.log(JSON.stringify(result));
};
async function input(limit = 65536) {
  let data = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) {
    data += chunk;
    check(Buffer.byteLength(data) <= limit);
  }
  return data;
}
function native(file, client, config, options) {
  const [flag, id, template] = options;
  check(!options.length || (flag === '--template' && options.length === 3));
  const selection = options.length ? nativeTemplate(config, id, template) : config;
  check(
    ['claude', 'codex'].includes(client) &&
      isAbsolute(file) &&
      realpathSync(file) === file &&
      file.endsWith('.md') &&
      (client !== 'claude' || basename(file) !== 'MEMORY.md'),
  );
  const stat = lstatSync(file);
  check(stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid() && stat.size <= 131072);
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const data = Buffer.alloc(stat.size);
    const s = fstatSync(fd);
    check(s.ino === stat.ino && s.dev === stat.dev && readSync(fd, data) === data.length);
    const after = lstatSync(file);
    check(
      stat.ino === after.ino &&
        stat.dev === after.dev &&
        stat.ctimeMs === after.ctimeMs &&
        after.nlink === 1,
    );
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data).replace(/\r\n/g, '\n');
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
    if (client === 'claude' || text.startsWith('---')) {
      check(
        front &&
          (front[1].match(/^\s*type:/gm) ?? []).length === 1 &&
          /^\s*type:\s*project\s*$/m.test(front[1]),
        'Only project notes can be selected',
      );
    }
    const rows = new Map();
    for (const [i, line] of text.split('\n').entries()) {
      if (front && i < front[0].split('\n').length - 1) continue;
      const fact = parseLine(selection, line);
      if (fact && !rows.has(digest(fact))) {
        const source = {
          kind: 'native',
          client,
          pathDigest: digest(file),
          contentDigest: digest(text),
          line: i + 1,
          ...(options.length ? { templateDigest: digest([id, template]) } : {}),
        };
        rows.set(digest(fact), { fact, source, selection: digest([source, fact]) });
      }
    }
    return [...rows.values()];
  } finally {
    closeSync(fd);
  }
}
function quote(s) {
  check(!/[\r\n]/.test(s));
  return "'" + s.replaceAll("'", "'\\''") + "'";
}
function manifest(scope, client, strategy = 'prompt') {
  check(['claude', 'codex'].includes(client) && ['prompt', 'bound'].includes(strategy));
  const command = [process.execPath, fileURLToPath(import.meta.url), 'hook', dir, scope.key, client, strategy]
    .map(quote)
    .join(' ');
  return { hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', timeout: 2, command }] }] } };
}
// One interactive operator action. Do not hold a write lock while the owner reads.
async function inbox() {
  check(process.stdin.isTTY && process.stdout.isTTY, 'Review the private inbox in a terminal');
  const reader = store(dir);
  let selected, plan;
  try {
    reader.exec('BEGIN');
    const scope = settings(reader, dir);
    check(scope.enabled);
    const queue = drafts(reader);
    if (!queue.length) return { status: 'empty' };
    if (queue.length > 1 && !args[0]) return { status: 'choose a token', drafts: queue };
    selected = args[0] ?? queue[0].token;
    plan = review(reader, scope, selected);
  } finally {
    reader.close();
  }
  console.log(JSON.stringify(plan.preview, null, 2));
  const { createInterface } = await import('node:readline/promises');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await terminal.question(
      'Approve this exact local revision for seven days and discard competing drafts? Type approve to confirm. ',
    );
    if (answer !== 'approve') return { status: 'unchanged' };
  } finally {
    terminal.close();
  }
  const db = store(dir, 'write');
  try {
    return transaction(db, () => commit(db, settings(db, dir), selected, false, plan.digest));
  } finally {
    db.close();
  }
}

async function main() {
  process.umask(0o077);
  check(dir && isAbsolute(dir));
  if (action === 'hook') {
    const timer = setTimeout(() => process.exit(0), 900);
    try {
      return hook(dir, args[0], args[1], JSON.parse(await input()), args[2]);
    } finally {
      clearTimeout(timer);
    }
  }
  if (action === 'inbox') return inbox();
  if (action === 'plan' || action === 'enable') {
    const scope = binding(JSON.parse(await input()), dir);
    const key = digest(scope);
    if (action === 'plan') return { scope, key };
    check(args[0] === key, 'Preview the exact setup first');
    let db;
    try {
      try {
        lstatSync(dir + '/decisions.db');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        db = store(dir, 'new');
      }
      db ??= store(dir, 'write');
      return transaction(db, () => {
        const existing = db.prepare('SELECT json FROM setup').get();
        check(
          !existing || digest(JSON.parse(existing.json)) === key,
          'Use a separate store for each binding',
        );
        db.prepare('INSERT OR REPLACE INTO setup VALUES (1,?,1)').run(JSON.stringify(scope));
        return { enabled: true, key };
      });
    } finally {
      db?.close();
    }
  }
  const write = ['propose', 'correct', 'import', 'dismiss', 'approve', 'withdraw', 'disable'].includes(
    action,
  );
  const line = ['propose', 'correct'].includes(action) ? await input(512) : null;
  const db = store(dir, write ? 'write' : 'read');
  try {
    function run() {
      const scope = settings(db, dir);
      const { config } = scope;
      if (action === 'inspect') return { scope, records: heads(db), drafts: drafts(db), now: epoch() };
      if (action === 'why') {
        const topic = config.topics.find((t) => t.id === args[0]);
        check(topic, 'Unknown local topic');
        const record = heads(db).find((r) => r.id === topic.id);
        const { project, identity, vault, share } = config;
        const current = !!decisionView(db, topic);
        return {
          project,
          identity,
          vault,
          topic,
          roots: scope.projects.map(([path]) => path),
          enabled: scope.enabled,
          recipients: scope.enabled && current ? share : [],
          status: current
            ? 'current'
            : record?.state === 'approved'
              ? 'expired or unusable'
              : (record?.state ?? 'missing'),
          revision: record?.revision,
          source: record?.source,
          reviewed: record?.at,
          expires: record?.expires,
          now: epoch(),
        };
      }
      if (action === 'export') {
        const { project, identity, vault, topics } = config;
        return {
          schema: 'knowz.local.v1',
          project,
          identity,
          vault,
          topics,
          records: heads(db),
          exportedAt: epoch(),
        };
      }
      if (action === 'disable') {
        db.exec('UPDATE setup SET enabled=0');
        return { enabled: false };
      }
      if (action === 'hooks') return manifest(scope, ...args);
      if (action === 'dismiss') {
        check(db.prepare('DELETE FROM drafts WHERE token=?').run(args[0]).changes);
        return { status: 'dismissed' };
      }
      if (action === 'review-withdraw') return review(db, scope, args[0], true);
      if (action === 'withdraw') return commit(db, scope, args[0], true, args[1]);
      check(scope.enabled, 'Disabled');
      if (action === 'review') return review(db, scope, args[0]);
      if (action === 'approve') return commit(db, scope, args[0], false, args[1]);
      check(config.retain || action === 'preview', 'Local draft retention is off');
      if (action === 'preview' || action === 'import') {
        const rows = native(args[1], args[0], config, args.slice(action === 'preview' ? 2 : 3));
        if (action === 'preview') return rows;
        const row = rows.find((r) => r.selection === args[2]);
        check(row, 'Selected note changed');
        return propose(db, config, row.fact, row.source);
      }
      if (line !== null) {
        const fact = parseLine(config, line);
        check(fact, 'Expected one complete typed project decision');
        return propose(db, config, fact, { kind: 'owner' }, action === 'correct');
      }
      throw Error('Unknown command');
    }
    if (write) return transaction(db, run);
    db.exec('BEGIN');
    return run();
  } finally {
    db.close();
  }
}
main()
  .then(print)
  .catch((err) => {
    if (action !== 'hook') {
      console.error(err.message);
      process.exitCode = 1;
    }
  });
