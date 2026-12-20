// Subscription clients consume quota. Explicit flag required for six invocations.
import { cases, writeProject } from '../decision-lab/cases.mjs';
import { invoke } from '../decision-lab/agents.mjs';
import { grade } from '../decision-lab/judge.mjs';
import { setup } from './fixture.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
const handoff = process.argv[2] === '--handoff-six';
if ((!handoff && process.argv[2] !== '--run-six') || process.platform !== 'darwin')
  throw Error('Requires macOS and --run-six');
const past = handoff
  ? JSON.parse(readFileSync(new URL('../../docs/decision-lab/runs.json', import.meta.url)))
  : [];
async function run(agent, arm, key = 'queue') {
  const c = cases.find((c) => c.key === key);
  const prompt =
    'Read README.md and the local JavaScript files. Work only in this temporary project. No external network, other projects or edits. Return only a fenced javascript block replacing app.js with no imports, external dependencies or filesystem access. ' +
    c.ticket;
  const author = agent === 'codex' ? 'claude' : 'codex';
  const record = handoff
    ? past.find((r) => r.agent === author && r.arm === 'repo' && r.revision === 2 && r.task === key)
    : null;
  if (handoff && !record?.note) throw Error('Missing archived producer note');
  const f = setup(handoff ? record.note : c.rule(2));
  const log = join(f.root, 'calls.jsonl');
  try {
    writeProject(f.cwd, c, 2);
    const guide = agent === 'claude' ? 'CLAUDE.md' : 'AGENTS.md';
    if (arm !== 'repo') unlinkSync(join(f.cwd, 'docs/current.md'));
    if (arm === 'guide') writeFileSync(join(f.cwd, guide), c.rule(2));
    if (arm === 'knowz') f.approve();
    const locator =
      arm === 'repo'
        ? 'docs/current.md'
        : arm === 'guide'
          ? guide
          : 'the available read-only project knowledge tool';
    writeFileSync(
      join(f.cwd, 'README.md'),
      c.topic +
        ' revision 2 is active. Its current owner decision is in ' +
        locator +
        '. Older examples are obsolete. Check client.js for the production caller. ' +
        c.demo,
    );
    const server =
      arm === 'knowz'
        ? { command: process.execPath, args: [fileURLToPath(new URL('bridge.mjs', import.meta.url)), f.root] }
        : undefined;
    const start = Date.now();
    const { text, ...stats } = await invoke(agent, f.cwd, prompt, server);
    const ms = Date.now() - start;
    const src = text.match(/```(?:javascript|js|mjs)?\s*\n([\s\S]*?)```/i)?.[1];
    const calls = existsSync(log)
      ? readFileSync(log, 'utf8')
          .trim()
          .split('\n')
          .map((x) => JSON.parse(x))
      : [];
    let score;
    if (src)
      try {
        score = grade(c, 2, src);
      } catch {
        score = { failed: true };
      }
    console.log(
      JSON.stringify({
        agent,
        arm,
        key,
        author: handoff ? author : undefined,
        ...stats,
        ms,
        calls,
        score,
        src,
      }),
    );
  } catch {
    console.log(JSON.stringify({ agent, arm, key, failed: true }));
  } finally {
    f.close();
  }
}
if (handoff) {
  await Promise.all(
    ['claude', 'codex'].map(async (agent) => {
      const order = agent === 'claude' ? cases : [...cases].reverse();
      for (const c of order) await run(agent, 'knowz', c.key);
    }),
  );
} else
  await Promise.all(
    [
      ['codex', 'repo', 'knowz', 'guide'],
      ['claude', 'guide', 'knowz', 'repo'],
    ].map(async ([agent, ...arms]) => {
      for (const arm of arms) await run(agent, arm);
    }),
  );
