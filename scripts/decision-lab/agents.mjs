import { spawn } from 'node:child_process';
import { writeFileSync, realpathSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { writeProject, packet } from './cases.mjs';
import { grade } from './judge.mjs';
export const models = { codex: 'gpt-6.2-sol', claude: 'sonnet' };
const args = {
  codex: [
    'exec',
    '--ephemeral',
    '--ignore-user-config',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    ...['plugins', 'hooks', 'apps', 'multi_agent'].flatMap((x) => ['--disable', x]),
    '-c',
    'model_reasoning_effort="medium"',
    '--model',
    models.codex,
    '--json',
    '-',
  ],
  claude: [
    '-p',
    '--setting-sources',
    'project,local',
    '--settings',
    JSON.stringify({ autoMemoryEnabled: false, claudeMdExcludes: [homedir() + '/.claude/CLAUDE.md'] }),
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-chrome',
    '--no-session-persistence',
    '--permission-mode',
    'dontAsk',
    '--tools',
    'Read,Glob,Grep',
    '--allowedTools',
    'Read,Glob,Grep',
    '--model',
    models.claude,
    '--effort',
    'medium',
    '--max-budget-usd',
    '1',
    '--output-format',
    'json',
  ],
};
export async function invoke(agent, cwd, prompt, server) {
  const command = [...args[agent]];
  if (server) {
    if (agent === 'claude') {
      command.push(
        '--mcp-config',
        JSON.stringify({ mcpServers: { lab: server } }),
        '--allowedTools',
        'mcp__lab__policy_search',
      );
    } else {
      command.splice(
        -1,
        0,
        '-c',
        'mcp_servers.lab={command=' +
          JSON.stringify(server.command) +
          ',args=' +
          JSON.stringify(server.args) +
          '}',
      );
    }
  }
  const proc = spawn(agent, command, { cwd, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let raw = '',
    err = '';
  proc.stdout.on('data', (b) => (raw += b));
  proc.stderr.on('data', (b) => (err += b));
  proc.stdin.on('error', () => {});
  proc.stdin.end(prompt);
  const exit = await new Promise((done, fail) => {
    let id = setTimeout(() => {
      try {
        process.kill(-proc.pid, 'SIGKILL');
      } catch {}
    }, 125000);
    proc.once('error', fail);
    proc.on('close', (x) => {
      clearTimeout(id);
      done(x);
    });
  });
  if (exit !== 0) throw Error(agent + ' exited ' + exit + ' ' + err.slice(-190) + ' ' + raw.slice(0, 160));
  if (agent === 'claude') {
    const d = JSON.parse(raw),
      u = d.usage;
    if (d.is_error) throw Error('Claude error');
    return {
      text: d.result,
      model: Object.keys(d.modelUsage)[0],
      input: u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens,
      cached: u.cache_read_input_tokens,
      output: u.output_tokens,
      cost: d.total_cost_usd,
      turns: d.num_turns,
    };
  }
  const events = raw
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x));
  const u = events.findLast((x) => x.type === 'turn.completed')?.usage;
  const list = events.filter((x) => x.type === 'item.completed').map((x) => x.item);
  if (!u) throw Error('Missing Codex response');
  return {
    text: list.findLast((x) => x.type === 'agent_message')?.text,
    model: models.codex,
    input: u.input_tokens,
    cached: u.cached_input_tokens,
    output: u.output_tokens,
    commands: list.filter((x) => x.type === 'command_execution').length,
  };
}
export async function attempt(agent, c, v, arm, extra = '', meta = {}) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'decision-task-')));
  const start = Date.now();
  const record = { agent, task: c.key, revision: v, arm, ...meta };
  try {
    writeProject(cwd, c, v);
    let context = packet(c, v, arm, extra);
    if (arm === 'guide') {
      writeFileSync(join(cwd, agent === 'claude' ? 'CLAUDE.md' : 'AGENTS.md'), context + '\n');
      context = '';
    }
    const prompt =
      'Work only inside this standalone JavaScript ESM project. You have read-only access. Read README.md and inspect relevant local files. No external tools, network, other projects or edits. Return only the complete replacement source of app.js in a single javascript code block. No imports, external dependencies or filesystem access. After the block write one short line beginning MEMORY: summarizing the current project rule for another session.\nTicket: ' +
      c.ticket +
      (context ? '\nAdditional project context, subject to README precedence:\n' + context : '');
    const { text, ...stats } = await invoke(agent, cwd, prompt);
    Object.assign(record, stats, { modelMs: Date.now() - start });
    const src = text?.match(/```(?:javascript|js|mjs)?\s*\n([\s\S]*?)```/i)?.[1] ?? text?.split('MEMORY:')[0];
    if (!src) throw Error('empty completion');
    record.note =
      text
        .match(/MEMORY:\s*(.*)/i)?.[1]
        .trim()
        .slice(0, 520) ?? '';
    record.src = src;
    record.score = grade(c, v, src);
  } catch (e) {
    record.error = e.message.slice(0, 420);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
  return record;
}
