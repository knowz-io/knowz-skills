import { readFileSync, writeFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

import { createHash } from 'node:crypto';
import { cases } from './cases.mjs';
import { caller } from './graph.mjs';
const url = 'https://api.knowz.io';
const root = process.env.DECISION_LAB;
const hash = (text) => createHash('sha256').update(text).digest('hex');
const check = (test, msg) => {
  if (!test) throw Error(msg);
};
export function verifiedText(row, c, v, state) {
  check(row.vaultId === state.vault && row.id === state.items[c.key], 'Scope mismatch');
  check(typeof row.content === 'string' && hash(row.content.trim()) === hash(c.rule(v)), 'Revision mismatch');
  return row.content.trim();
}
export function connect() {
  check(
    root && statSync(root).isDirectory() && !(statSync(root).mode & 0o077),
    'Set DECISION_LAB to private lab directory',
  );
  const file = join(root, 'tenant.json'),
    state = JSON.parse(readFileSync(file));
  const home = join(root, 'hosted');
  check(
    state.profile === 'decision-lab-' + root.split('/').at(-1).toLowerCase() && state.tenant,
    'Unbound profile',
  );
  function measure(...args) {
    return execute(home, ...args);
  }
  // The private lab parent is outside the enrolled hosted directory. Keep
  // credentials, host and vault identical for paired ordinary cloud searches.
  function measureDirect(topic) {
    return execute(root, 'search', topic, '--limit','1','--explain','--vault',state.vault);
  }
  function execute(cwd,...args) {
    const start = performance.now();
    const r = spawnSync('knowz', [...args, '--profile', state.profile, '--api-url', url, '--json'], {
      cwd,
      env: {
        USER: process.env.USER,
        HOME: home,
        KNOWZ_CONFIG_DIR: join(home, '.knowz'),
        PATH: process.env.PATH,
      },
      timeout: 30000,
      maxBuffer: 4000000,
      encoding: 'utf8',
    });
    if (r.status !== 0)
      throw Error(
        'Knowz ' +
          args[0] +
          ' failed (' +
          r.status +
          ') ' +
          (r.stderr || '').replace(/\S{20,}/g, '[redacted]').slice(0, 135),
      );
    const ms = Math.round(performance.now() - start);
    const source = r.stderr.match(/^source=(cache|cloud) /m)?.[1];
    return { rows: JSON.parse(r.stdout), ms, source };
  }
  function cli(...args) {
    return measure(...args).rows;
  }
  // A transient identity check must never let an unverified profile through.
  // Do not retry writes, scored lookups, or identity mismatches.
  function verify() {
    for (const delay of [600, 1800, 0]) {
      try {
        return check(cli('whoami').tenant?.id === state.tenant, 'Wrong tenant');
      } catch (error) {
        if (!delay || !/whoami failed \(4\).*fetch failed/i.test(error.message)) throw error;
        console.warn('Transient whoami failure. Retrying before any data access.');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
      }
    }
  }
  function save() {
    writeFileSync(file + '.tmp', JSON.stringify(state, null, 2), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  }
  return { cli, state, verify, save, measure, measureDirect };
}
async function publish(v) {
  check(v === 1 || v === 2, 'revision');
  const { state, cli, verify, save } = connect();
  verify();
  check(!state.revision || v >= state.revision, 'Never downgrade an active revision');
  const label = 'Decision Lab • Engineering';
  const vaults = cli('vault', 'list');
  if (!state.vault) {
    check(v === 1 && !vaults.some((x) => x.name === label), 'Expected a new lab');
    state.vault = cli('vault', 'create', label, '--description', 'Synthetic benchmark decisions only').id;
    check(state.vault, 'No vault identifier');
    save();
  } else
    check(
      vaults.some((x) => x.name === label && x.id === state.vault),
      'Wrong vault',
    );
  const scope = ['--vault', state.vault];
  for (const c of cases) {
    let id = state.items[c.key];
    if (!id) {
      check(v === 1, 'Missing base rule');
      const created = cli(
        'knowledge',
        'create',
        c.topic + ' project policy',
        '--type',
        'Note',
        '--content',
        c.rule(v),
        ...scope,
      );
      id = created.id ?? created.knowledgeId;
      check(id, 'No item ID returned');
      state.items[c.key] = id;
      save();
    } else {
      const row = cli('knowledge', 'get', id, '--content', ...scope);
      if (row.content?.trim() !== c.rule(v)) {
        check(v === 2 && state.revision === 1, 'Unexpected rule change');
        verifiedText(row, c, 1, state);
        cli('knowledge', 'update', id, '--content', c.rule(v), ...scope);
      }
    }
    const after = cli('knowledge', 'get', id, '--content', ...scope);
    verifiedText(after, c, v, state);
    console.log(c.key, 'verified revision', v, 'server version', after.version);
  }
  state.revision = v;
  save();
  const start = Date.now();
  cli('sync', 'pull', '--driver', 'sqlite', ...scope);
  for (const c of cases) {
    const local = cli('local', 'search', c.topic, '--mode', 'fts', '--driver', 'sqlite', ...scope);
    check(
      local.some((x) => x.id === state.items[c.key] && x.vaultId === state.vault),
      'Scoped local match missing',
    );
    verifiedText(cli('local', 'show', state.items[c.key], '--content', ...scope), c, v, state);
  }
  console.log('CLI pull and three local ID and digest checks', Date.now() - start, 'ms');
}
export async function retrieve(c, v, arm) {
  const { cli, state, verify } = connect();
  verify();
  check(state.revision === v, 'Publish correct revision first');
  const meta = { delivered: false, graph: false };
  let text = '';
  const start = performance.now();
  try {
    const hits = cli('search', c.topic, '--vault', state.vault, '--limit', '5');
    meta.searchMs = Math.round(performance.now() - start);
    check(Array.isArray(hits) && hits.every((h) => h.vaultId === state.vault), 'Out-of-scope search');
    const rank = hits.findIndex((h) => h.knowledgeId === state.items[c.key]);
    check(rank >= 0, 'No current search hit');
    meta.rank = rank + 1;
    const row = cli('knowledge', 'get', hits[rank].knowledgeId, '--content', '--vault', state.vault);
    text = verifiedText(row, c, v, state);
    meta.digest = hash(text);
    meta.delivered = true;
    if (arm === 'graph') {
      text += '\n' + caller(root, c, v);
      meta.graph = true;
    }
  } catch (e) {
    meta.lookupError = e.message.split(' (')[0].slice(0, 65);
  }
  meta.lookupMs = Math.round(performance.now() - start);
  return { text, meta };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, version] = process.argv.slice(2);
  if (action === 'publish') await publish(Number(version));
  else if (action === 'check') {
    const { verify, state } = connect();
    verify();
    for (const c of cases) {
      const { meta } = await retrieve(c, state.revision, 'graph');
      console.log(c.key, meta);
      if (!meta.delivered || !meta.graph) process.exitCode = 1;
    }
  } else throw Error('Expected publish 1, publish 2 or check');
}
