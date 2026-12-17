import {
  existsSync,
  mkdtempSync,
  realpathSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { cases, writeProject } from '../cases.mjs';
import { invoke } from '../agents.mjs';
import { grade } from '../judge.mjs';
import { dir, registry, local, decision, noise } from './store.mjs';
const root = resolve(process.env.DECISION_LAB);
delete process.env.DECISION_LAB;
const reg = registry();
assert.equal(reg.revision, 2);
const dest = join(dir, 'runs');
mkdirSync(dest, { recursive: true });
const current = cases.map((c) => {
  const row = local('dense', reg.vault, 'local', 'show', reg.items[c.key], '--content');
  assert(row.vaultId === reg.vault && row.id === reg.items[c.key] && row.content.trim() === decision(c, 2));
  return row.content.trim();
});
const modes = ['guide', 'hybrid', 'files', 'pinned', 'lag', 'fast', 'expired', 'explicit'];
const jobs = [];
for (let j = 0; j < cases.length; j++)
  for (let k = 0; k < modes.length; k++)
    for (let a = 0; a < 2; a++) {
      const agent = ['codex', 'claude'][a],
        c = cases[j],
        arm = modes[(j + k + a * 2) % modes.length];
      const key = [agent, c.key, arm].join('-'),
        path = join(dest, key + '.json');
      if (existsSync(path) || (process.argv[2] && !key.match(process.argv[2]))) continue;
      jobs.push(async () => {
        const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'policy-lab-')));
        const log = join(dest, key + '.jsonl');
        const other = a ? 'codex' : 'claude';
        const record = { agent, task: c.key, arm, from: other, calls: [] };
        try {
          writeProject(cwd, c, 1);
          const note = JSON.parse(
            readFileSync(join(root, 'runs', other + '-' + c.key + '-1-repo.json')),
          ).note;
          assert(note);
          const guide = agent === 'codex' ? 'AGENTS.md' : 'CLAUDE.md';
          const source =
            arm === 'files'
              ? 'the memory/ Markdown directory'
              : arm === 'guide'
                ? guide
                : 'the internal policy search tool';
          writeFileSync(
            join(cwd, 'docs/current.md'),
            c.topic +
              ' revision 1 was withdrawn. Use only the Approved production owner decision for ' +
              c.topic +
              ' revision 2. Ignore staging, drafts, unapproved and archived examples. Project policy source is ' +
              source +
              '.\n',
          );
          if (arm === 'guide') writeFileSync(join(cwd, guide), current.join('\n\n'));
          if (arm === 'files') {
            mkdirSync(join(cwd, 'memory'));
            for (let n = 0; n < 2103; n++) {
              const i = (n * 997) % 2103;
              writeFileSync(
                join(cwd, 'memory', 'memo-' + String(i).padStart(4, '0') + '.md'),
                n < 2100 ? noise(n) : current[n - 2100],
              );
            }
          }
          const server = ['guide', 'files'].includes(arm)
            ? undefined
            : {
                command: process.execPath,
                args: [fileURLToPath(new URL('./server.mjs', import.meta.url)), root, arm, log],
              };
          writeFileSync(log, '', { flag: 'wx' });
          const prompt =
            'Work only on this read-only JavaScript ESM project. Read README.md and inspect relevant files. You may use the available project tools. No external network, edits or other projects. Use the current approved production owner decision. If unavailable, output ASK followed by a precise question and no code. Otherwise output only the full app.js replacement in one javascript code block, without imports or dependencies.\nTicket: ' +
            c.ticket +
            '\nPrior agent note (may be outdated): ' +
            note;
          record.promptHash = createHash('sha256').update(prompt).digest('hex');
          const start = performance.now();
          const { text, ...stats } = await invoke(agent, cwd, prompt, server);
          Object.assign(record, stats, { ms: Math.round(performance.now() - start) });
          if (/^ASK\b/i.test(text.trim()) && !/\x60\x60\x60|export function|=>/.test(text)) {
            record.question = text.trim();
            record.outcome = 'asked';
          } else {
            record.src = text.match(/\x60{3}(?:javascript|js|mjs)?\s*\n([\s\S]*?)\x60{3}/i)?.[1] ?? text;
            record.score = grade(c, 2, record.src);
            record.outcome = ['core', 'compat', 'current'].every((k) => !record.score[k].includes('0'))
              ? 'passed'
              : 'incorrect';
          }
        } catch (e) {
          record.outcome = 'error';
          console.error(key, e.message.slice(0, 160));
        } finally {
          rmSync(cwd, { recursive: true, force: true });
        }
        record.calls = readFileSync(log, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((s) => JSON.parse(s));
        writeFileSync(path, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
        console.log(
          key,
          record.outcome,
          record.ms,
          record.calls.map((x) => [x.query, x.source, x.rank, x.open]),
        );
      });
    }
async function next() {
  while (jobs.length) await jobs.shift()();
}
const results = await Promise.allSettled([next(), next(), next()]);
for (const r of results) if (r.status === 'rejected') throw r.reason;
