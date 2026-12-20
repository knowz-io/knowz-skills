// Optional subscription experiment. Review output manually before any replay.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { invoke } from '../../decision-lab/agents.mjs';
import { setup } from '../fixture.mjs';

const mode = process.argv[2];
if (!['--run-eight', '--direct-four'].includes(mode))
  throw Error('Use --run-eight or --direct-four to authorize subscription calls');
for (const key of [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'ANTHROPIC_BASE_URL',
  'OPENAI_BASE_URL',
])
  delete process.env[key];

const cases = {
  installer: {
    prompt:
      'Markdown skill hashes change after installation. A parser currently sets an object property content: fence.content where fence.content is the original source sliced from the first character of the skill to (excluding) the LF before the closing triple backticks. Supply just the replacement JS expression for fence.content. Leave all other characters intact.',
    rule: 'Markdown skill installation must reproduce the original bytes including one line feed belonging to the file at the closing boundary. Preserve any additional trailing blank lines.',
  },
  startup: {
    prompt:
      'A background check sometimes prevents synchronization on launch. In an async TypeScript method just after registering watchers, replace these statements only. The boolean setting syncOnStartup controls full sync. Pull detection also initiates a quiet check. Available code: this.startPullDetection(); if (!this.settings.syncOnStartup) return; await this.runFullSync();',
    rule: 'Startup must run exactly one operation. If syncOnStartup is on, await full sync and skip pull detection. Otherwise start pull detection. Do not change watcher registration.',
  },
};

async function trial(agent, task, arm) {
  const c = cases[task];
  const f = setup(c.rule);
  const guided = arm === 'knowz';
  try {
    if (guided) f.approve();
    const prompt =
      'Isolated synthetic coding task. No files, network, commands, edits or external sources. ' +
      (guided ? 'First query the read-only project policy_search MCP tool for current guidance. ' : '') +
      'Return only the requested replacement inside a single javascript code block. No comments. ' +
      c.prompt +
      (arm === 'direct' ? ' Current project guidance: ' + c.rule : '');
    const start = Date.now();
    const { text, cost, ...stats } = await invoke(
      agent,
      f.cwd,
      prompt,
      guided
        ? {
            command: process.execPath,
            args: [fileURLToPath(new URL('../bridge.mjs', import.meta.url)), f.root],
          }
        : undefined,
    );
    const ms = Date.now() - start;
    const file = join(f.root, 'calls.jsonl');
    const calls = existsSync(file)
      ? readFileSync(file, 'utf8')
          .trim()
          .split('\n')
          .map((x) => JSON.parse(x))
      : [];
    const code = text.match(/```\w*\s*\n([\s\S]*?)```/)?.[1]?.trim();
    console.log(JSON.stringify({ agent, task, arm, ms, ...stats, calls, code }));
  } catch {
    console.log(JSON.stringify({ agent, task, arm, error: 'incomplete' }));
  } finally {
    f.close();
  }
}
await Promise.all(
  ['codex', 'claude'].map(async (agent, index) => {
    for (const task of Object.keys(cases)) {
      const order = mode === '--direct-four' ? ['direct'] : ['native', 'knowz'];
      if ((task === 'installer') === Boolean(index)) order.reverse();
      for (const arm of order) await trial(agent, task, arm);
    }
  }),
);
