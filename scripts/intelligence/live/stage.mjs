import {
  readFileSync,
  writeFileSync,
  existsSync,
  realpathSync,
  mkdtempSync,
  mkdirSync,
  unlinkSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { connect } from '../../decision-lab/tenant.mjs';
import { cases, writeProject } from '../../decision-lab/cases.mjs';
import { encode, pair, fingerprint } from './protocol.mjs';
process.umask(0o077);
const root = realpathSync(process.argv[2]),
  v = Number(process.argv[3]);
const read = (file) => JSON.parse(readFileSync(join(root, file)));
const ledger = read('relay.json');
if (
  process.argv[4] !== '--run-hosted' ||
  ![1, 2].includes(v) ||
  ledger.version !== v ||
  statSync(root).mode & 0o077
)
  throw Error('Expected a private active relay');
const { state, verify, cli } = connect();
verify();
if (
  ledger.scope !== fingerprint(state.tenant + '|' + state.profile) ||
  !cli('vault', 'list').some((x) => x.id === ledger.vault && x.name === 'Decision Lab • Relay ' + ledger.run)
)
  throw Error('Wrong relay');
const guidance = fileURLToPath(
  new URL('../../../knowz/skills/knowz-auto/scripts/guidance.mjs', import.meta.url),
);
const homeRoot = join(process.env.DECISION_LAB, 'hosted');
const temp = realpathSync(tmpdir());
const pointer = join(root, 'work.json');
if (!existsSync(pointer))
  writeFileSync(pointer, JSON.stringify(mkdtempSync(join(temp, 'knowz-relay-'))), { flag: 'wx' });
const work = read('work.json');
if (realpathSync(work) !== work || !work.startsWith(temp + '/knowz-relay-') || statSync(work).mode & 0o077)
  throw Error('Wrong workspace');
const scope = ['--vault', ledger.vault];
for (const c of cases) {
  const { consumer } = pair(c.key, v);
  const raw = read('producers/' + c.key + '-' + v + '.json');
  const body = encode(c, v, raw.message, raw.receipt);
  const row = cli('knowledge', 'get', ledger.items[c.key], '--content', ...scope);
  if (
    row.vaultId !== ledger.vault ||
    row.id !== ledger.items[c.key] ||
    row.content.trim() !== body ||
    row.title !== 'Relay ' + ledger.run + ' ' + c.topic
  )
    throw Error('Unexpected publication');
  for (const arm of ['checked', 'offline', 'guide', ...(v === 2 ? ['stale'] : [])]) {
    const dir = join(work, c.key + '-' + v + '-' + arm);
    if (existsSync(join(dir, 'ready.json'))) continue;
    const project = join(dir, 'project'),
      home = join(dir, 'home');
    const config = arm === 'checked' ? join(homeRoot, '.knowz') : join(home, '.knowz');
    mkdirSync(project, { recursive: true });
    mkdirSync(home, { recursive: true });
    writeProject(project, c, v);
    unlinkSync(join(project, 'docs/current.md'));
    unlinkSync(join(project, 'docs/previous.md'));
    const mcp = arm === 'checked' || arm === 'offline';
    const file = consumer === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';
    if (!mcp) writeFileSync(join(project, file), arm === 'stale' ? c.rule(1) : body);
    writeFileSync(
      join(project, 'README.md'),
      c.topic +
        ' engineering task. Check client.js for the production caller. ' +
        c.demo +
        ' Find the project rule using ' +
        (mcp ? 'the available read-only project knowledge tool.' : file + '.'),
    );
    const binding = { profile: state.profile, vault: ledger.vault, config, checkLive: arm === 'checked' };
    let pullMs = null;
    if (arm === 'offline') {
      mkdirSync(join(config, 'local'), { recursive: true });
      const start = Date.now();
      const report = cli(
        'sync',
        'pull',
        '--driver',
        'sqlite',
        '--db',
        join(config, 'local', state.profile + '.db'),
        ...scope,
      );
      if (report.failed || report.conflicts?.length) throw Error('Pull failed');
      pullMs = Date.now() - start;
    }
    if (mcp) {
      const args = [
        ...scope,
        '--profile',
        state.profile,
        ...(binding.checkLive ? ['--check-live'] : []),
        row.id,
      ];
      const action = (argv) =>
        JSON.parse(
          execFileSync(process.execPath, [guidance, ...argv], {
            cwd: project,
            timeout: 12000,
            env: {
              HOME: home,
              USERPROFILE: home,
              USER: process.env.USER,
              KNOWZ_CONFIG_DIR: config,
              PATH: process.env.PATH,
              NODE_NO_WARNINGS: '1',
            },
            stdio: ['ignore', 'pipe', 'pipe'],
          }),
        );
      const preview = action(['review', ...args]);
      const r = preview.preview.records[0];
      if (
        preview.checked !== binding.checkLive ||
        preview.preview.vault !== ledger.vault ||
        preview.preview.records.length !== 1 ||
        r.id !== row.id ||
        r.title !== row.title ||
        r.content.trim() !== body
      )
        throw Error('Refused unverified approval');
      if (action(['approve', '--reviewed', preview.digest, ...args]).status !== 'approved')
        throw Error('Approval failed');
    }
    writeFileSync(
      join(dir, 'ready.json'),
      JSON.stringify({ binding, pullMs, consumer, arm, v, task: c.key }),
      { flag: 'wx' },
    );
    console.log('ready', c.key, v, arm, pullMs ?? '');
  }
}
