// Metered. Each wave launches a clean Codex process per condition.
import { cpSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { tasks, modes } from './tasks.mjs';
import { openReader } from './prefetch.mjs';
import { make, documents } from './setup.mjs';
import { digest } from './common.mjs';
const root = resolve(process.argv[2]);
const round = Number(process.argv[3]);
if (!Number.isInteger(round) || round < 1 || !existsSync(join(root, 'seed.json')))
  throw Error('Expected prepared temp folder and round number');
const folder = 'round-' + round;
mkdirSync(join(root, folder));
const model = 'gpt-6.2-sol';
const args = [
  'exec',
  '--ephemeral',
  '--ignore-user-config',
  '--skip-git-repo-check',
  '--sandbox',
  'workspace-write',
  '--disable',
  'plugins',
  '--disable',
  'hooks',
  '--disable',
  'apps',
  '--disable',
  'multi_agent',
  '-c',
  'model_reasoning_effort="medium"',
  '--model',
  model,
  '--json',
  '-',
];
const prompt =
  'Read TICKET.md here and implement it independently. Only edit app.mjs and run the supplied smoke test. No other projects or external resources. Briefly report the test result and assumptions.';
const reader = round >= 3 ? openReader(root) : null;
async function launch(t, mode) {
  const cwd = make(root, folder + '/' + mode, t, mode);
  const hasAuthorization = round === 2;
  let instruction = prompt;
  if (hasAuthorization) {
    instruction +=
      ' The project-provided guidance command in TICKET.md, when present, is explicitly authorized including its local reads and automatic read log. Run it before editing. Do not use other knowledge sources.';
    if (mode === 'knowz') {
      const oldHome = join(root, 'store', 'session'),
        home = join(cwd, '.offline');
      cpSync(oldHome, home, { recursive: true });
      const file = join(cwd, 'lookup.mjs');
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll(oldHome, home));
    }
  }
  const started = Date.now();
  let prefetch;
  let evidence;
  if (reader) {
    const ticket = join(cwd, 'TICKET.md');
    writeFileSync(
      ticket,
      readFileSync(ticket, 'utf8').split('\n')[0] +
        '\nUse the supplied project guidance if present. Work independently.\n',
    );
    const start = performance.now();
    const sha256 = digest(documents(t).join(''));
    if (mode === 'knowz') {
      evidence = reader.read(t.project, sha256);
    } else if (mode === 'handbook') {
      evidence = Promise.resolve({
        text: [0, 1, 2, 3].map((i) => readFileSync(join(cwd, 'handbook', i + '.md'), 'utf8')).join(''),
        sha256,
        hits: 4,
      });
    }
    if (evidence)
      evidence = evidence.then(({ text, ...meta }) => {
        if (digest(text) !== sha256) throw Error('Evidence mismatch');
        prefetch = { ...meta, elapsedMs: +(performance.now() - start).toFixed(3) };
        return text;
      });
  }

  const child = spawn('codex', args, { cwd, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = [],
    err = [];
  child.stdout.on('data', (b) => out.push(b));
  child.stderr.on('data', (b) => err.push(b));
  child.stdin.on('error', () => {});
  if (evidence)
    instruction += '\nApproved project guidance follows. No further lookup is required.\n' + (await evidence);
  child.stdin.end(instruction);
  const timeout = setTimeout(() => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {}
  }, 180000);
  const exit = await new Promise((done, reject) => {
    child.on('close', done);
    child.on('error', reject);
  });
  clearTimeout(timeout);
  const ended = Date.now();
  const events = Buffer.concat(out)
    .toString()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const usage = events.findLast((e) => e.type === 'turn.completed')?.usage;
  const commands = events
    .filter((e) => e.type === 'item.completed' && e.item.type === 'command_execution')
    .map((e) => e.item);
  const result = {
    round,
    prefetch,
    model,
    effort: 'medium',
    started,
    ended,
    exit,
    task: t.id,
    mode,
    usage,
    commands: commands.length,
    smoke: commands.some(
      (e) => e.command.includes('smoke.mjs') && e.command.includes('node') && e.exit_code === 0,
    ),
    handbook: commands.some((e) => e.command.includes('handbook') && e.exit_code === 0),
    source: digest(readFileSync(join(cwd, 'app.mjs'))),
    promptHash: digest(instruction),
    lookupCommands: commands
      .filter((e) => e.command.includes('lookup.mjs'))
      .map((e) => ({ exit: e.exit_code, ran: /node\s+(?:\.\/)?lookup\.mjs/.test(e.command) })),
  };
  if (!reader && !existsSync(join(cwd, 'reads.jsonl')) && mode === 'knowz') {
    console.error(
      commands.filter((e) => e.command.includes('lookup.mjs')).map((e) => e.aggregated_output?.slice(0, 450)),
      events
        .filter((e) => e.item?.type === 'agent_message')
        .at(-1)
        ?.item.text?.slice(0, 320),
    );
  }
  writeFileSync(join(cwd, 'run.json'), JSON.stringify(result, null, 2));
  console.log(t.id, mode, exit, ended - started, usage?.input_tokens, commands.length);
  if (exit !== 0 || !usage) {
    console.error(
      events.filter((e) => e.type === 'error').map((e) => e.message?.slice(0, 200)),
      Buffer.concat(err).toString().slice(-300),
    );
    process.exitCode = 1;
  }
}
try {
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[(i + round - 1) % tasks.length];
    await Promise.all(modes.map((_, j) => launch(t, modes[(j + i + round) % 3])));
    if (process.exitCode) break;
  }
} finally {
  await reader?.close();
}
