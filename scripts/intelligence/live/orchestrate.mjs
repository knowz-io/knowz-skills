// Explicit foreground lab job, safe to run as a supervised background process.
// No registration, implicit credential selection, automatic retry of scored work or installation.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { cases } from '../../decision-lab/cases.mjs';
import { phases } from './protocol.mjs';
process.umask(0o077);
const [folder, flag, order] = process.argv.slice(2);
if ((order && order !== '--reverse') || !folder || !['--status', '--run-hosted'].includes(flag))
  throw Error('Specify private directory and --status or --run-hosted');
if (flag === '--run-hosted') mkdirSync(folder, { recursive: true });
const root = realpathSync(folder),
  stat = lstatSync(folder);
if (!stat.isDirectory() || stat.mode & 0o077 || stat.uid !== process.getuid())
  throw Error('Expected private lab directory');
const ledger = () =>
  existsSync(join(root, 'relay.json')) ? JSON.parse(readFileSync(join(root, 'relay.json'))) : { version: 0 };
const phaseDone = (phase) =>
  phases[phase][2].every((arm) =>
    cases.every((c) => existsSync(join(root, 'runs', [phase, c.key, arm].join('-') + '.json'))),
  );
function status() {
  const state = ledger();
  console.log(
    JSON.stringify({
      reversed: existsSync(join(root, 'reversed')),
      version: state.version,
      pending: !!state.pending || (!!state.started && !state.vault),
      completed: Object.keys(phases).filter(phaseDone),
      interruptedPull: existsSync(join(root, 'interrupt.json')),
      refreshes: ['refresh', 'withdraw'].filter((key) =>
        cases.every((c) => existsSync(join(root, key + '-' + c.key + '.json'))),
      ),
    }),
  );
}
function run(script, ...args) {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL(script + '.mjs', import.meta.url)), ...args],
    { stdio: ['ignore', 'inherit', 'ignore'] },
  );
  if (result.status !== 0) throw Error(script + ' stopped. Inspect private state before resuming.');
}
function advance() {
  if (process.platform !== 'darwin' || !process.env.DECISION_LAB)
    throw Error('Requires macOS grader and isolated DECISION_LAB');
  const lock = join(root, 'orchestrator.lock');
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    const version = ledger().version;
    if (order === '--reverse' && !existsSync(join(root, 'reversed'))) {
      if (existsSync(join(root, 'producers'))) throw Error('Cannot change order during a run');
      writeFileSync(join(root, 'reversed'), 'reverse arm order', { flag: 'wx' });
    }
    if (![0, 1, 2, 3].includes(version)) throw Error('Invalid checkpoint');
    for (const [phase, [required, v]] of Object.entries(phases)) {
      if (phaseDone(phase)) continue;
      if (ledger().version > required) throw Error('Missing earlier results, cannot rewind');
      if (required === 1) run('produce', join(root, 'producers'), '--synthetic-only');
      if (ledger().version < required) run('publish', root, String(required), '--run-hosted');
      if (required === v) run('stage', root, String(v), '--run-hosted');
      if (phase === 'updated' || phase === 'withdrawn') run('recovery', root, '--run-hosted');
      run('consume', root, phase, '--run-live');
      if (!phaseDone(phase)) throw Error('Incomplete consumer batch');
    }
    run('audit', root);
  } finally {
    unlinkSync(lock);
  }
}
if (flag === '--run-hosted') advance();
status();
