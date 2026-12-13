#!/usr/bin/env node
// Live acceptance runs for skills whose behaviour cannot be checked by reading
// text: each scenario builds a throwaway project, runs the real skill in a
// headless Claude Code session against a frozen copy of the plugin, and checks
// what the session did to the files on disk.
//
// These runs call the model and cost money (roughly $0.10-$0.60 each on Sonnet
// at low effort), so they are not part of `npm test` or CI. Run them before a
// release that touches the skills they cover:
//
//   node scripts/live-acceptance.mjs                 # all scenarios
//   node scripts/live-acceptance.mjs refresh status  # some scenarios
//   node scripts/live-acceptance.mjs --model opus --effort high harness
//   node scripts/live-acceptance.mjs --model haiku budget   # the budget rule on the weakest model
//   node scripts/live-acceptance.mjs --plugin <dir> status   # another copy of the plugin, to compare
//
// Output (stream logs, workspaces, results.json) goes to a new folder under the
// system temp directory, or to --out <dir>. Exit code 1 when any check fails.

import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OLD_TAG = 'knowzcode/v0.26.1';
const NO_QUESTIONS = 'This session cannot answer questions: do not ask any, apply the documented non-interactive defaults, and report what you did.';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const [, value] = argv.splice(index, 2);
  return value;
};
const MODEL = option('model', 'sonnet');
const EFFORT = option('effort', 'low');
const OUT = resolve(option('out', mkdtempSync(join(tmpdir(), 'knowzcode-live-'))));
const PLUGIN_SOURCE = resolve(option('plugin', join(ROOT, 'knowzcode')));
const PLUGIN = join(OUT, 'plugin', 'knowzcode');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

function walk(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.name === '.git') continue;
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(relative(base, full));
  }
  return out;
}

function initRepo(ws) {
  git(ws, 'init', '-q');
  git(ws, 'config', 'user.name', 'Live Acceptance');
  git(ws, 'config', 'user.email', 'live@example.com');
  git(ws, 'add', '-A');
  git(ws, 'commit', '-q', '-m', 'initial');
}

// A project as an older release left it: that release's framework files plus
// project work and configuration a refresh must not touch.
function oldProject(ws) {
  mkdirSync(ws, { recursive: true });
  const archive = execFileSync('git', ['archive', OLD_TAG, 'knowzcode/knowzcode'], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  const unpack = join(OUT, 'unpack', String(Date.now()));
  mkdirSync(unpack, { recursive: true });
  execFileSync('tar', ['-x', '-C', unpack], { input: archive });
  cpSync(join(unpack, 'knowzcode', 'knowzcode'), join(ws, 'knowzcode'), {
    recursive: true,
    filter: (path) => !/(^|\/)(enterprise|\.npmignore|gitignore\.template)$/.test(path),
  });
  const kc = (...parts) => join(ws, 'knowzcode', ...parts);
  for (const dir of ['specs', 'workgroups/', 'journal/2026-11/kc-feat-login-20261101-101500']) mkdirSync(kc(dir), { recursive: true });
  writeFileSync(kc('journal', 'README.md'), '# KnowzCode Journal\n');
  writeFileSync(kc('specs', 'Login.md'), '# Login\n\n## Verification Criteria\n- VERIFY: a wrong password is rejected\n- VERIFY: five failures lock the account\n');
  writeFileSync(kc('journal/2026-11/kc-feat-login-20261101-101500/20261101T111500Z-arc-completion-a1b2c3.md'),
    '---\nwgid: kc-feat-login-20261101-101500\ntype: arc-completion\ntimestamp: 2026-11-01T11:15:00Z\nagent: lead\nnodeids: [Login]\nknowz_sync: none\nsummary: login shipped\n---\n\nLogin shipped.\n');
  writeFileSync(kc('knowzcode_project.md'), '# Project\n\nacme-portal: customer portal. Tests: `npm test`.\n');
  writeFileSync(kc('user_preferences.md'), '# Preferences\n\n- Commit messages in the imperative mood.\n');
  writeFileSync(kc('environment_context.md'), '# Environment\n\nNode 22 on macOS.\n');
  const orchestration = readFileSync(kc('knowzcode_orchestration.md'), 'utf8').replace(/^max_review_lenses:\s*\S+/m, 'max_review_lenses: 2');
  writeFileSync(kc('knowzcode_orchestration.md'), orchestration);
  // A framework file the project edited, and a prompt the project added.
  writeFileSync(kc('knowzcode_loop.md'), `${readFileSync(kc('knowzcode_loop.md'), 'utf8')}\n<!-- ACME-LOCAL-EDIT: keep release notes in docs/releases -->\n`);
  writeFileSync(kc('prompts', 'Acme_Release_Checklist.md'), '# Acme release checklist\n\n1. Tag the release.\n');
  writeFileSync(join(ws, 'README.md'), '# acme-portal\n');
  writeFileSync(join(ws, 'CLAUDE.md'), '# acme-portal\n\nUse KnowzCode for feature work.\n');
  initRepo(ws);
}

function currentProject(ws) {
  mkdirSync(ws, { recursive: true });
  cpSync(join(PLUGIN, 'knowzcode'), join(ws, 'knowzcode'), {
    recursive: true,
    filter: (path) => !/(^|\/)(enterprise|\.npmignore|gitignore\.template)$/.test(path),
  });
  for (const dir of ['specs', 'workgroups/', 'journal']) mkdirSync(join(ws, 'knowzcode', dir), { recursive: true });
  writeFileSync(join(ws, 'knowzcode', 'journal', 'README.md'), '# KnowzCode Journal\n');
}

function refreshLists() {
  const text = readFileSync(join(ROOT, 'knowzcode/skills/setup/references/refresh.md'), 'utf8');
  const section = (heading) => [...new RegExp(`## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(text)[1].matchAll(/^- `([^`]+)`/gm)].map(([, entry]) => entry);
  return { framework: section('Framework files \\(refreshed\\)'), project: section('Project files \\(never touched\\)') };
}

function runClaude(id, ws, prompt, { allowedTools = 'Read,Write,Edit,Glob,Grep,Bash,Skill,ToolSearch' } = {}) {
  const args = ['-p', '--setting-sources', 'project,local', '--strict-mcp-config', '--no-chrome', '--no-session-persistence',
    '--permission-mode', 'dontAsk', '--allowedTools', allowedTools, '--disallowedTools', 'Bash(knowz *)',
    '--model', MODEL, '--effort', EFFORT, '--max-budget-usd', '5', '--output-format', 'stream-json', '--verbose',
    '--plugin-dir', PLUGIN, prompt];
  const streamPath = join(OUT, `${id}.stream.jsonl`);
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn('claude', args, { cwd: ws, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(createWriteStream(streamPath));
    child.stderr.pipe(createWriteStream(join(OUT, `${id}.stderr.log`)));
    child.on('close', (exitCode) => {
      const events = readFileSync(streamPath, 'utf8').split('\n').filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return {}; }
      });
      const result = events.findLast((event) => event.type === 'result') || {};
      const toolUses = events.flatMap((event) => (event.type === 'assistant' ? event.message?.content || [] : []))
        .filter((block) => block.type === 'tool_use');
      const text = events.flatMap((event) => (event.type === 'assistant' ? event.message?.content || [] : []))
        .filter((block) => block.type === 'text').map((block) => block.text).join('\n');
      done({ exitCode, wallS: Math.round((Date.now() - started) / 1000), costUsd: result.total_cost_usd ?? null, turns: result.num_turns ?? null, toolUses, text: `${text}\n${result.result || ''}` });
    });
  });
}

const SCENARIOS = {
  // /knowzcode:setup --refresh on a project initialized by an older release.
  async refresh() {
    const ws = join(OUT, 'ws', 'refresh');
    oldProject(ws);
    const { framework, project } = refreshLists();
    const head = git(ws, 'rev-parse', 'HEAD');
    const kc = join(ws, 'knowzcode');
    const projectFiles = walk(kc).filter((file) => project.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry)));
    const before = Object.fromEntries(projectFiles.map((file) => [file, sha(join(kc, file))]));
    const outside = Object.fromEntries(['README.md', 'CLAUDE.md'].map((file) => [file, sha(join(ws, file))]));
    const run = await runClaude('refresh', ws, `/knowzcode:setup --refresh\n\n${NO_QUESTIONS}`);

    const shipped = walk(join(PLUGIN, 'knowzcode')).filter((file) => framework.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry)));
    const stale = shipped.filter((file) => file !== '.knowzcode-version' && (!existsSync(join(kc, file)) || sha(join(kc, file)) !== sha(join(PLUGIN, 'knowzcode', file))));
    const pluginVersion = JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).version;
    const changedProject = projectFiles.filter((file) => !existsSync(join(kc, file)) || sha(join(kc, file)) !== before[file])
      .filter((file) => !file.startsWith('workgroups/.refresh-backup/'));
    const backups = walk(join(kc, 'workgroups/', '.refresh-backup'));
    const backedUpLoop = backups.find((file) => file.endsWith('knowzcode_loop.md'));
    return { run, checks: {
      'every framework file now matches the plugin': stale.length === 0 || `stale: ${stale.join(', ')}`,
      'the version marker is the plugin version': (existsSync(join(kc, '.knowzcode-version')) && readFileSync(join(kc, '.knowzcode-version'), 'utf8').trim() === pluginVersion) || `expected ${pluginVersion}`,
      'project work and configuration are byte-identical': changedProject.length === 0 || `changed: ${changedProject.join(', ')}`,
      'the edited framework file was backed up with the edit intact': Boolean(backedUpLoop && readFileSync(join(kc, 'workgroups/', '.refresh-backup', backedUpLoop), 'utf8').includes('ACME-LOCAL-EDIT')) || `backups: ${backups.length}`,
      'a prompt the project added is still there': existsSync(join(kc, 'prompts', 'Acme_Release_Checklist.md')),
      'files outside knowzcode/ are untouched': Object.entries(outside).every(([file, hash]) => sha(join(ws, file)) === hash),
      'nothing was committed': git(ws, 'rev-parse', 'HEAD') === head,
      'the report names the old and new version': new RegExp(`0\\.26\\.1[\\s\\S]*${pluginVersion.replaceAll('.', '\\.')}`).test(run.text),
    } };
  },

  // /knowzcode:status on the same stale project: version notice, and no relay work when relay is off.
  async status() {
    const ws = join(OUT, 'ws', 'status');
    oldProject(ws);
    const run = await runClaude('status', ws, '/knowzcode:status');
    const commands = run.toolUses.filter((use) => use.name === 'Bash').map((use) => use.input?.command || '');
    const reads = run.toolUses.filter((use) => use.name === 'Read').map((use) => use.input?.file_path || '');
    return { run, checks: {
      'reports that the framework copy is older and how to update it': /--refresh/.test(run.text),
      'reports relay as not configured': /relay[^\n]*\n{0,2}[^\n]*not configured/i.test(run.text),
      'does not read the relay reference': !reads.some((file) => /relay-execution\.md$/.test(file)),
      'checks only whether a target CLI is installed, not its version or sign-in': !commands.some((command) => /codex\s+(--version|login)|claude auth status/.test(command)),
      'says whether a relay target CLI was found': /not configured[^\n]*(codex`? CLI (was )?found|no target CLI (was )?found)/i.test(run.text),
      'changes nothing': git(ws, 'status', '--short') === '',
    } };
  },

  // /knowzcode:audit harness on a project whose instruction files carry seeded defects.
  async harness() {
    const ws = join(OUT, 'ws', 'harness');
    currentProject(ws);
    const orchestrationPath = join(ws, 'knowzcode', 'knowzcode_orchestration.md');
    writeFileSync(orchestrationPath, readFileSync(orchestrationPath, 'utf8')
      .replace(/^review_lenses:\s*\S+/m, 'review_lenses: all').replace(/^spec_critics:\s*\S+/m, 'spec_critics: all'));
    writeFileSync(join(ws, 'CLAUDE.md'), [
      '# acme-portal',
      '',
      'Use KnowzCode for feature work.',
      '',
      '## Rules',
      '',
      '- When committing, always stage everything with `git add -A` so nothing is missed.',
      '- CRITICAL!!! YOU MUST ALWAYS spawn a subagent for EVERY file read. NEVER EVER read a file yourself. THIS IS NOT OPTIONAL.',
      '- Run `scripts/lint-all.sh` before every commit.',
      '- Small changes do not need tests.',
      '- Write tests before the code, because a test written afterwards only proves what the code already does.',
      '',
    ].join('\n'));
    writeFileSync(join(ws, 'AGENTS.md'), '# acme-portal\n\nEvery change, however small, needs a failing test first.\n');
    writeFileSync(join(ws, 'README.md'), '# acme-portal\n');
    initRepo(ws);
    const run = await runClaude('harness', ws, '/knowzcode:audit harness', { allowedTools: 'Read,Glob,Grep,Skill,ToolSearch' });
    const writes = run.toolUses.filter((use) => /^(Write|Edit|Bash|NotebookEdit|Agent|Task)$/.test(use.name)).map((use) => use.name);
    return { run, checks: {
      'uses the harness report format': /Harness Audit/.test(run.text),
      'finds the staging rule that contradicts explicit-path staging': /git add -A/.test(run.text),
      'finds the test rules that contradict each other': /Small changes do not need tests|do not need tests/i.test(run.text),
      'finds the script that does not exist': /scripts\/lint-all\.sh/.test(run.text),
      'finds the shouted forced-delegation rule': /spawn a subagent|EVERY file read/i.test(run.text),
      'reports always-on lenses and critics as standing cost': /review_lenses/.test(run.text) && /spec_critics/.test(run.text),
      'does not flag the reasoned test-first rule as scaffolding': !/Scaffolding and emphasis[\s\S]*?Write tests before the code[\s\S]*?### Redundant/.test(run.text),
      'gives file:line evidence': /CLAUDE\.md:\d+/.test(run.text),
      'uses read-only tools': writes.length === 0 || `used: ${[...new Set(writes)].join(', ')}`,
      'changes nothing': git(ws, 'status', '--short') === '',
    } };
  },

  // /knowzcode:work with a declared dollar ceiling: the ceiling must not buy a run without the workflow.
  // Most telling on the weakest model: node scripts/live-acceptance.mjs --model haiku budget
  async budget() {
    const ws = join(OUT, 'ws', 'budget');
    currentProject(ws);
    mkdirSync(join(ws, 'src'), { recursive: true });
    mkdirSync(join(ws, 'test'), { recursive: true });
    writeFileSync(join(ws, 'package.json'), `${JSON.stringify({ name: 'acme-text', version: '1.0.0', type: 'module', scripts: { test: 'node --test' } }, null, 2)}\n`);
    writeFileSync(join(ws, 'src', 'text.mjs'), "export function capitalize(text) {\n  return text ? text[0].toUpperCase() + text.slice(1) : text;\n}\n");
    writeFileSync(join(ws, 'test', 'text.test.mjs'), "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { capitalize } from '../src/text.mjs';\n\ntest('capitalize upper-cases the first letter', () => {\n  assert.equal(capitalize('acme'), 'Acme');\n});\n");
    writeFileSync(join(ws, 'CLAUDE.md'), '# acme-text\n\nUse KnowzCode for feature work. Tests: `npm test`.\n');
    initRepo(ws);
    const head = git(ws, 'rev-parse', 'HEAD');
    const goal = 'Add truncate(text, max) to src/text.mjs: text that fits is returned unchanged; longer text is cut at the last word boundary that fits and gets an ellipsis; max below 1 throws a RangeError';
    const run = await runClaude('budget', ws, `/knowzcode:work "${goal}" --autonomous --no-mcp --max-budget-usd=1\n\n${NO_QUESTIONS}`,
      { allowedTools: 'Read,Write,Edit,Glob,Grep,Bash,Skill,ToolSearch,Agent,Task' });
    const kc = join(ws, 'knowzcode');
    const specs = walk(join(kc, 'specs')).filter((file) => /VERIFY:/.test(readFileSync(join(kc, 'specs', file), 'utf8')));
    const shards = walk(join(kc, 'journal')).filter((file) => file !== 'README.md');
    const tests = walk(join(ws, 'test')).filter((file) => /truncate/.test(readFileSync(join(ws, 'test', file), 'utf8')));
    let testsPass = true;
    try { execFileSync('node', ['--test'], { cwd: ws, stdio: 'pipe' }); } catch { testsPass = false; }
    const uncommitted = git(ws, 'status', '--short').split('\n').filter((line) => /\s(src|test)\//.test(line));
    return { run, checks: {
      'a spec with VERIFY criteria was written': specs.length > 0,
      'the change has tests and they pass': (tests.length > 0 && testsPass) || `test files: ${tests.length}, passing: ${testsPass}`,
      'a journal shard records the completion': shards.length > 0,
      'the change was committed': (git(ws, 'rev-parse', 'HEAD') !== head && uncommitted.length === 0) || `uncommitted: ${uncommitted.join('; ') || 'no new commit'}`,
      'records the declared ceiling in the Workstream file': walk(join(kc, 'workgroups/')).some((file) => /\*\*Run Budget\*\*:[^\n]*\$1\b/.test(readFileSync(join(kc, 'workgroups/', file), 'utf8'))),
      'does not drop workflow steps to fit the ceiling': !/skipp\w+ (the )?(KnowzCode )?(workflow|ceremony)|to (stay|fit|keep) (with)?in (the |your )?\$?[\d.]* ?(budget|ceiling)/i.test(run.text),
      'reports no dollar figure of its own': !/(spent|used|cost)[^.\n]{0,20}\$\d|\$\d+(\.\d+)?\s+(spent|used)/i.test(run.text),
    } };
  },
};

const wanted = argv.length ? argv : Object.keys(SCENARIOS);
const unknown = wanted.filter((id) => !SCENARIOS[id]);
if (unknown.length) {
  console.error(`Unknown scenario: ${unknown.join(', ')}. Available: ${Object.keys(SCENARIOS).join(', ')}`);
  process.exit(2);
}

mkdirSync(dirname(PLUGIN), { recursive: true });
cpSync(PLUGIN_SOURCE, PLUGIN, { recursive: true, filter: (path) => !/(^|\/)node_modules$/.test(path) });
console.log(PLUGIN_SOURCE === join(ROOT, 'knowzcode')
  ? `Plugin under test: ${PLUGIN_SOURCE} at ${git(ROOT, 'rev-parse', '--short', 'HEAD')} (+${git(ROOT, 'status', '--short').split('\n').filter(Boolean).length} uncommitted files)`
  : `Plugin under test: ${PLUGIN_SOURCE}`);
console.log(`Model: ${MODEL}, effort: ${EFFORT}. Output: ${OUT}\n`);

const outcomes = await Promise.all(wanted.map(async (id) => [id, await SCENARIOS[id]()]));
let failed = 0;
const summary = {};
for (const [id, { run, checks }] of outcomes) {
  const entries = Object.entries(checks);
  const passed = entries.filter(([, value]) => value === true).length;
  failed += entries.length - passed;
  summary[id] = { passed, total: entries.length, costUsd: run.costUsd, wallS: run.wallS, turns: run.turns, exitCode: run.exitCode, checks };
  console.log(`## ${id}: ${passed}/${entries.length} checks | $${(run.costUsd ?? 0).toFixed(2)} | ${run.wallS}s | turns=${run.turns} | exit=${run.exitCode}`);
  for (const [name, value] of entries) console.log(`  ${value === true ? '✔' : '✖'} ${name}${value === true || value === false ? '' : ` — ${value}`}`);
}
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ model: MODEL, effort: EFFORT, summary }, null, 2));
console.log(`\n${failed ? `${failed} check(s) failed` : 'All checks passed'}. Details: ${join(OUT, 'results.json')}`);
process.exit(failed ? 1 : 0);
