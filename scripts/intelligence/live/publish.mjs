import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  rmSync,
  statSync,
  realpathSync,
} from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { cases } from '../../decision-lab/cases.mjs';
import { connect } from '../../decision-lab/tenant.mjs';
import { encode, cancelledText, fingerprint, pair } from './protocol.mjs';
process.umask(0o077);
const root = realpathSync(process.argv[2]),
  revision = Number(process.argv[3]);
if (process.argv[4] !== '--run-hosted' || ![1, 2, 3].includes(revision) || statSync(root).mode & 0o077)
  throw Error('Expected a private synthetic run and explicit --run-hosted');
const { state, cli, verify } = connect();
const check = (ok, m) => {
  if (!ok) throw Error(m);
};
const stateFile = join(root, 'relay.json');
const lock = join(root, 'writer.lock');
mkdirSync(lock);
try {
  verify();
  const vaults = cli('vault', 'list');
  check(
    vaults.some((v) => v.id === state.vault && v.name === 'Decision Lab • Engineering'),
    'Wrong lab',
  );
  const load = (c, v) => {
    if (!v) return null;
    if (v === 3) return cancelledText;
    const row = JSON.parse(readFileSync(join(root, 'producers', c.key + '-' + v + '.json')));
    check(row.author === pair(c.key, v).author && row.task === c.key && row.revision === v, 'Wrong producer');
    return encode(c, v, row.message, row.receipt);
  };
  for (const c of cases) load(c, revision);
  const ledger = existsSync(stateFile)
    ? JSON.parse(readFileSync(stateFile))
    : {
        run: randomBytes(5).toString('hex'),
        scope: fingerprint(state.tenant + '|' + state.profile),
        items: {},
        version: 0,
        history: [],
      };
  check(
    ledger.scope === fingerprint(state.tenant + '|' + state.profile) && ledger.version + 1 === revision,
    'Run scope or revision mismatch',
  );
  const save = () => {
    writeFileSync(stateFile + '.tmp', JSON.stringify(ledger, null, 2));
    renameSync(stateFile + '.tmp', stateFile);
  };
  const label = 'Decision Lab • Relay ' + ledger.run;
  const started = Date.now();
  if (!ledger.vault) {
    check(
      !ledger.started && !vaults.some((v) => v.name === label),
      'Reconcile pending creation manually before resuming',
    );
    ledger.started = true;
    save();
    ledger.vault = cli(
      'vault',
      'create',
      label,
      '--description',
      'Disposable synthetic coding handoff test only',
    ).id;
    check(ledger.vault, 'Vault creation not confirmed');
    save();
  } else
    check(
      vaults.some((v) => v.name === label && v.id === ledger.vault),
      'Unexpected relay vault',
    );
  const scope = ['--vault', ledger.vault];
  for (const c of cases) {
    const title = 'Relay ' + ledger.run + ' ' + c.topic,
      body = load(c, revision);
    let id = ledger.items[c.key];
    const get = () => {
      const r = cli('knowledge', 'get', id, '--content', ...scope);
      check(r.id === id && r.vaultId === ledger.vault && r.title === title, 'Wrong relay item');
      return r;
    };
    if (!id) {
      check(revision === 1 && !ledger.pending, 'Reconcile pending item first');
      ledger.pending = c.key;
      save();
      const created = cli('knowledge', 'create', title, '--type', 'Note', '--content', body, ...scope);
      id = created.id ?? created.knowledgeId;
      check(id, 'Missing receipt');
      ledger.items[c.key] = id;
      delete ledger.pending;
      save();
    } else {
      const before = get().content?.trim();
      if (before !== body) {
        check(
          revision > 1 && before === load(c, revision - 1) && !ledger.pending,
          'External edit or pending write',
        );
        ledger.pending = c.key;
        save();
        cli('knowledge', 'update', id, '--content', body, ...scope);
      }
    }
    const now = get();
    check(now.content?.trim() === body, 'Publication not confirmed');
    if (ledger.pending === c.key) delete ledger.pending;
    save();
    console.log('verified', c.key, 'generation', revision, 'server version', now.version);
  }
  ledger.version = revision;
  ledger.history.push({ revision, ms: Date.now() - started });
  save();
} finally {
  rmSync(lock, { recursive: true });
}
