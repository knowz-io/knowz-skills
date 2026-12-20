// Exercise the installed CLI and stored approvals. Only disposable QA databases are touched.
import { existsSync, readFileSync, writeFileSync, realpathSync, statSync, mkdtempSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readStore } from '../../../knowz/skills/knowz-auto/scripts/store.mjs';
import { fileURLToPath } from 'node:url';
import { connect } from '../../decision-lab/tenant.mjs';
import { cases } from '../../decision-lab/cases.mjs';
import { cancelledText, encode, fingerprint } from './protocol.mjs';
process.umask(0o077);
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const root = realpathSync(process.argv[2]);
const read = (file) => JSON.parse(readFileSync(join(root, file)));
const ledger = read('relay.json'),
  work = realpathSync(read('work.json'));
const v = ledger.version;
check(
  process.argv[3] === '--run-hosted' &&
    [2, 3].includes(v) &&
    process.platform === 'darwin' &&
    dirname(work) === realpathSync(tmpdir()) &&
    /^knowz-relay-\w+$/.test(basename(work)) &&
    [root, work].every((p) => !(statSync(p).mode & 0o077) && statSync(p).uid === process.getuid()),
  'Expected private live lab',
);
const { state, cli, verify } = connect();
verify();
check(
  ledger.scope === fingerprint(state.tenant + '|' + state.profile) &&
    cli('vault', 'list').some(
      (x) => x.id === ledger.vault && x.name === 'Decision Lab • Relay ' + ledger.run,
    ),
  'Wrong relay',
);
function body(c, v) {
  if (v === 3) return cancelledText;
  const p = read('producers/' + c.key + '-' + v + '.json');
  return encode(c, v, p.message, p.receipt);
}
const scope = ['--vault', ledger.vault];
for (const c of cases) {
  const row = cli('knowledge', 'get', ledger.items[c.key], '--content', ...scope);
  check(
    row.id === ledger.items[c.key] && row.vaultId === ledger.vault && row.content.trim() === body(c, v),
    'Unexpected publication',
  );
}
function match(db, v) {
  return readStore(db, (store) => {
    const rows = store.prepare('SELECT id,vault_id,content,sync_state FROM items').all();
    return (
      rows.length === cases.length &&
      cases.every((c) =>
        rows.some(
          (r) =>
            r.id === ledger.items[c.key] &&
            r.vault_id === ledger.vault &&
            r.sync_state === 'synced' &&
            r.content?.trim() === body(c, v),
        ),
      )
    );
  });
}
const args = (db) => ['sync', 'pull', '--driver', 'sqlite', '--db', db, ...scope];
async function pull(db) {
  const start = Date.now();
  const result = cli(...args(db));
  return {
    ms: Date.now() - start,
    clean: !result.failed && !result.conflicts?.length,
    exact: await match(db, v),
  };
}
const save = (key, row) => {
  writeFileSync(join(root, key + '.json'), JSON.stringify(row), { flag: 'wx' });
  console.log(key, row);
};
if (v === 2 && !existsSync(join(root, 'interrupt.json'))) {
  const db = join(mkdtempSync(join(work, 'interrupted-')), 'new.db');
  const home = join(process.env.DECISION_LAB, 'hosted');
  const child = spawn(
    'knowz',
    [...args(db), '--profile', state.profile, '--api-url', 'https://api.knowz.io', '--json'],
    {
      cwd: home,
      env: {
        USER: process.env.USER,
        PATH: process.env.PATH,
        HOME: home,
        KNOWZ_CONFIG_DIR: join(home, '.knowz'),
      },
      stdio: 'ignore',
      detached: true,
      timeout: 30000,
    },
  );
  let observed = false;
  const timer = setInterval(() => {
    if (!observed && child.pid && existsSync(db)) {
      observed = true;
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {}
    }
  }, 2);
  const [, signal] = await once(child, 'close').finally(() => clearInterval(timer));
  let complete = false;
  try {
    complete = await match(db, v);
  } catch {
    /* DB may predate schema creation. */
  }
  save('interrupt', {
    killed: observed && signal === 'SIGKILL',
    complete,
    resume: await pull(db),
    repeat: await pull(db),
  });
}
const lookup = fileURLToPath(new URL('../../../knowz/skills/knowz-auto/scripts/lookup.mjs', import.meta.url));
for (const c of cases) {
  const key = (v === 2 ? 'refresh-' : 'withdraw-') + c.key;
  if (existsSync(join(root, key + '.json'))) continue;
  const dir = join(work, c.key + '-' + (v - 1) + '-offline'),
    home = join(dir, 'home'),
    config = join(home, '.knowz'),
    db = join(config, 'local', state.profile + '.db');
  check(realpathSync(db) === db && statSync(db).nlink === 1, 'Invalid offline store');
  function readLocal() {
    const r = spawnSync(
      process.execPath,
      [lookup, '--mode', 'reviewed', '--profile', state.profile, ...scope],
      {
        cwd: join(dir, 'project'),
        timeout: 5000,
        env: { HOME: home, USERPROFILE: home, KNOWZ_CONFIG_DIR: config, PATH: '' },
      },
    );
    const row = JSON.parse(r.stdout);
    return {
      status: row.status,
      old: r.status === 0 && row.hits?.length === 1 && row.hits[0].content.trim() === body(c, v - 1),
      withheld: r.status === 1 && row.hits?.length === 0,
    };
  }
  const pre = key + '-before';
  if (!existsSync(join(root, pre + '.json'))) {
    check(await match(db, v - 1), 'Invalid initial replica');
    save(pre, readLocal());
  }
  save(key, { before: read(pre + '.json'), pull: await pull(db), after: readLocal() });
}
