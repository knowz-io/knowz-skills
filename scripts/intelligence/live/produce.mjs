// Author sessions are intentionally separated from consumer directories and CLI credentials.
import {
  appendFileSync,
  writeFileSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  mkdirSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { cases, writeProject } from '../../decision-lab/cases.mjs';
import { invoke } from '../../decision-lab/agents.mjs';
import { pair, extract } from './protocol.mjs';
const base = process.argv[2];
if (process.argv[3] !== '--synthetic-only') throw Error('explicit synthetic-only flag required');
mkdirSync(base, { recursive: true, mode: 0o700 });
async function author(c, v) {
  const { author } = pair(c.key, v);
  const file = join(base, c.key + '-' + v + '.json');
  if (existsSync(file)) {
    extract(c, v, JSON.stringify(JSON.parse(readFileSync(file)).message));
    return;
  }
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'knowz-author-')));
  try {
    writeProject(cwd, c, v);
    const start = Date.now();
    const { text, ...usage } = await invoke(
      author,
      cwd,
      'You are the investigating engineer. Read README.md and the canonical owner file it identifies, and inspect client.js to identify the exported production caller of ' +
        c.fn +
        '. Historical files may be stale. No edits, network, other projects or outside tools. Return JSON only with exactly two keys, rule (the exact single-line current owner rule verbatim, trimmed) and caller (the exported function name). Another coding session will receive this via Knowz.',
    );
    const message = extract(c, v, text);
    writeFileSync(
      file,
      JSON.stringify(
        {
          author,
          task: c.key,
          revision: v,
          message,
          receipt: randomBytes(6).toString('hex'),
          usage,
          start,
          ms: Date.now() - start,
        },
        null,
        2,
      ) + '\n',
      { flag: 'wx', mode: 0o600 },
    );
    console.log('verified', author, c.key, v);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
for (const v of [1, 2]) {
  for (const group of [cases.slice(0, 2), cases.slice(2)]) {
    const runs = await Promise.allSettled(group.map((c) => author(c, v)));
    runs.forEach((r, i) => {
      if (r.status === 'rejected') {
        const reason = r.reason.message;
        const type =
          reason === 'unverified-handoff'
            ? 'unverified'
            : r.reason instanceof SyntaxError
              ? 'format'
              : /limit|quota/i.test(reason)
                ? 'limit'
                : (reason.match(/^(codex|claude) exited (null|[0-9]+)/)?.[0] ?? 'unavailable');
        appendFileSync(
          join(base, 'failures.jsonl'),
          JSON.stringify({ task: group[i].key, revision: v, author: pair(group[i].key, v).author, type }) +
            '\n',
          { mode: 0o600 },
        );
        console.log('failed', group[i].key, v, type);
        process.exitCode = 1;
      }
    });
  }
}
