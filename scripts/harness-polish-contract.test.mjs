import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const exists = (path) => existsSync(join(ROOT, path));

const WORK = 'knowzcode/skills/work/SKILL.md';
const RUN_BUDGET = 'knowzcode/skills/work/references/run-budget.md';
const SPAWN_PROMPTS = 'knowzcode/skills/work/references/spawn-prompts.md';
const SETUP = 'knowzcode/skills/setup/SKILL.md';
const REFRESH = 'knowzcode/skills/setup/references/refresh.md';
const AUDIT = 'knowzcode/skills/audit/SKILL.md';
const HARNESS_AUDIT = 'knowzcode/skills/audit/references/harness-audit.md';
const STATUS = 'knowzcode/skills/status/SKILL.md';
const ENFORCER = 'knowzcode/agents/enterprise-enforcer.md';
const CONTINUE = 'knowzcode/skills/continue/SKILL.md';

const body = (path) => read(path).replace(/^---\n[\s\S]*?\n---\n/, '');
function section(path, heading) {
  const match = new RegExp(`\\n## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(read(path));
  assert.ok(match, `${path} has a "## ${heading}" section`);
  return match[1];
}

function frontmatter(path) {
  const match = /^---\n([\s\S]*?)\n---/.exec(read(path));
  assert.ok(match, `${path} has YAML frontmatter`);
  const fields = {};
  for (const line of match[1].split('\n')) {
    const field = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (field) fields[field[1]] = field[2].replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

function agentTurnCeilings(dir) {
  return Object.fromEntries(
    readdirSync(join(ROOT, dir))
      .filter((name) => name.endsWith('.md'))
      .map((name) => [name.slice(0, -3), Number(frontmatter(`${dir}/${name}`).maxTurns)])
  );
}

// --- Enterprise enforcer reaches Knowz through the plugin's declared server ---

const KNOWZ_READ_TOOLS = ['list_vaults', 'search_knowledge', 'ask_question', 'get_knowledge_item'];

test('the enterprise enforcer can read Knowz under the default and the plugin-declared server prefix', () => {
  const tools = frontmatter(ENFORCER).tools.split(',').map((tool) => tool.trim());
  for (const prefix of ['mcp__knowz__', 'mcp__plugin_knowz_knowz__']) {
    for (const tool of KNOWZ_READ_TOOLS) {
      assert.ok(tools.includes(`${prefix}${tool}`), `enforcer tools include ${prefix}${tool}`);
    }
  }
  assert.match(body(ENFORCER), /mcp__plugin_knowz_knowz__/, 'the enforcer instructions (not only its tool list) name the plugin-declared prefix');
});

test('the enterprise enforcer stays read-only', () => {
  const tools = frontmatter(ENFORCER).tools.split(',').map((tool) => tool.trim());
  for (const tool of tools) {
    assert.doesNotMatch(tool, /^(Write|Edit|NotebookEdit|Agent)$/, `enforcer must not be granted ${tool}`);
    assert.doesNotMatch(
      tool,
      /(create|update|amend|delete|upload|attach|consolidate|bulk_rename)/,
      `enforcer must not be granted a Knowz write tool: ${tool}`
    );
  }
});

// --- Every packet states the agent's turn ceiling, and the stated numbers are real ---

test('spawn prompts state each turn ceiling exactly as the agent definitions set it', () => {
  const ceilings = agentTurnCeilings('knowzcode/agents');
  const counts = new Map();
  for (const value of Object.values(ceilings)) counts.set(value, (counts.get(value) || 0) + 1);
  const [defaultCeiling] = [...counts.entries()].sort((left, right) => right[1] - left[1])[0];

  const text = read(SPAWN_PROMPTS);
  const rule = /\*\*Limits line \(every packet\):\*\*[^\n]+/.exec(text);
  assert.ok(rule, 'spawn-prompts.md has a "Limits line (every packet)" rule');
  assert.match(rule[0], /Turn ceiling: \{/, 'the rule gives the line to render');
  assert.match(rule[0], new RegExp(`\\b${defaultCeiling} for\\b`), `the rule states the default ceiling ${defaultCeiling}`);
  for (const [name, value] of Object.entries(ceilings)) {
    if (value === defaultCeiling) continue;
    assert.match(rule[0], new RegExp(`\`${name}\` ${value}\\b`), `the rule states ${name} = ${value}`);
  }
  const named = [...rule[0].matchAll(/`([a-z][a-z-]+)` (\d+)\b/g)].filter(([, name]) => name in ceilings);
  for (const [, name, value] of named) {
    assert.equal(Number(value), ceilings[name], `${name} is stated as ${value} but its definition says ${ceilings[name]}`);
  }
  const knowz = agentTurnCeilings('knowz/agents');
  assert.equal(knowz.reader, knowz.writer, 'the rule states one ceiling for the Knowz reader and writer');
  assert.match(rule[0], new RegExp(`Knowz \`reader\` and \`writer\` ${knowz.reader}\\b`));
  assert.match(text, new RegExp(`> \\*\\*Turn ceiling\\*\\*: ${ceilings.reviewer} turns`), 'the delegated reviewer template states the same ceiling');
});

test('a lead that reads one role section still reads the packet rules in the header', () => {
  assert.match(read(WORK), /\*\*Spawn Prompts\*\*:[^\n]*header rules[^\n]*that role's section/);
});

test('the Lean reviewer packet carries the reviewer turn ceiling and the run budget', () => {
  const reviewerCeiling = agentTurnCeilings('knowzcode/agents').reviewer;
  const text = read(WORK);
  assert.match(text, new RegExp(`> \\*\\*Turn ceiling\\*\\*: ${reviewerCeiling}\\b`));
  assert.match(text, /> \*\*Run budget\*\*: /, 'the reviewer packet has a run-budget line');
});

// --- Run budgets: visible, honest about what is measured, never a licence to skip the fixed steps ---

test('the work skill offers a time budget and a declared dollar ceiling', () => {
  const text = read(WORK);
  assert.match(text, /\| `--time-budget=<duration>` \|/);
  assert.match(text, /\| `--max-budget-usd=<n>` \|/);
  assert.match(text, /## Step 2\.7: Run Budget/);
  assert.match(text, /references\/run-budget\.md/);
  assert.ok(exists(RUN_BUDGET), `${RUN_BUDGET} exists`);
});

test('a usage-percentage cap is not offered, because the session cannot read its usage', () => {
  for (const path of [WORK, RUN_BUDGET]) {
    assert.doesNotMatch(read(path), /\| `--usage-cap/, `${path} must not list a --usage-cap flag`);
  }
  assert.match(read(RUN_BUDGET), /usage percentage is not offered, because/i, 'the reference says why a usage cap is not offered');
});

test('a budget never removes a fixed step', () => {
  const fixed = section(RUN_BUDGET, 'What a budget never changes');
  assert.match(fixed, /never removes a fixed step/i);
  for (const step of [/`VERIFY:`/, /test-first/i, /independent review/i, /re-audit[^\n]*HIGH or CRITICAL/i, /safety pauses/i, /journal shard/i]) {
    assert.match(fixed, step, `"What a budget never changes" names ${step}`);
  }
  for (const role of ['lens-migrations', 'security-officer', 'enterprise-enforcer']) {
    assert.ok(fixed.includes(role), `a risk-triggered or gate-blocking role is not droppable for budget: ${role}`);
  }
  const planning = section(RUN_BUDGET, 'Planning to the budget');
  assert.doesNotMatch(planning, /independent review|re-audit|security|migrations|enforcer/i, 'the droppable list holds discretionary depth only');
  assert.match(planning, /skipped for budget/);
  assert.match(read(WORK), /## Step 2\.7: Run Budget[\s\S]{0,900}never[^\n]*fixed step/i, 'the work skill states the rule where the budget is parsed');
});

test('the rule a budget must not break is in the always-loaded skill, not only in the reference', () => {
  // Measured: Haiku and Sonnet at low effort never opened run-budget.md, and Haiku,
  // shown a declared $1 ceiling, skipped the spec, the review, the shard and the commit.
  // After the first rewrite Sonnet, given 2 minutes, kept "every fixed step" and made each one short:
  // no RED output kept, a reviewer told to read instead of probe. Thinning is the same failure as skipping.
  const fixedList = section(WORK, 'How This Workflow Runs');
  assert.match(fixedList, /\*\*What is fixed\*\*, in every execution mode[^\n]*budget/, 'the fixed list itself says a budget does not change it');
  const step = section(WORK, 'Step 2\\.7: Run Budget \\(optional\\)');
  assert.match(step, /never removes or shortens a fixed step/i);
  assert.match(step, /How This Workflow Runs/, 'Step 2.7 points at the one list of fixed steps instead of keeping a second copy');
  assert.match(step, /normal depth/i, 'a fixed step is not thinned to fit');
  assert.match(step, /as far as the budget reaches[^\n]*pause/i, 'when the fixed steps do not fit, the run pauses part-way');
  assert.match(step, /skips or squeezes/i);
  assert.match(step, /not a cheaper run/i, 'skipping the workflow is named as a different job, not a saving');
  assert.match(step, /never a reason to skip or cut short a fixed step/i, 'an unmetered dollar ceiling cannot justify doing less');
  assert.match(step, /no dollar figure/i, 'the run does not report spend it cannot read');
  assert.match(step, /date -u \+%s/, 'the start time comes from the clock');
});

test('the work skill itself says how a run that is out of time pauses', () => {
  const step = section(WORK, 'Step 2\\.7: Run Budget \\(optional\\)');
  assert.match(step, /\*\*Status\*\*: Active/);
  assert.match(step, /\*\*Paused\*\*: budget/);
  assert.match(step, /\[BUDGET-PAUSE\]/);
  assert.match(step, /Say "continue"/, 'the pause tells the user the words that resume it');
  assert.match(step, /uncommitted|not commit/i, 'unreviewed work is not committed to fit a budget');
});

test('a Workstream ID carries the real UTC time, not a placeholder', () => {
  const step = section(WORK, 'Step 1: Generate Workstream ID');
  assert.match(step, /date -u \+%Y%m%d-%H%M%S/);
  assert.match(step, /never[^\n]*placeholder/i);
});

test('time is measured and dollars are declared, not metered', () => {
  const text = read(RUN_BUDGET);
  assert.match(text, /date -u \+%s/, 'elapsed time comes from the clock');
  assert.match(text, /cannot read (?:what it has spent|its own spend)/i, 'the reference does not invent a dollar meter');
  assert.match(text, /claude -p[^\n]*--max-budget-usd/, 'a hard dollar stop is the host flag');
  assert.match(text, /80%/, 'the checkpoint threshold is stated');
  assert.match(text, /\[BUDGET-PAUSE\]/, 'an exhausted budget pauses with a marker');
});

test('an exhausted budget pauses before Gate #3 instead of finalizing unreviewed work', () => {
  const text = read(RUN_BUDGET);
  assert.match(text, /(?:never|do not)[^\n]*(?:finali[sz]e|commit)[^\n]*(?:unreviewed|without the review|before the review)/i);
  assert.match(text, /\*\*Status\*\*: Active/, 'a paused Workstream keeps the status that continue looks for');
  assert.match(text, /\*\*Paused\*\*: budget/);
});

test('finish ships the same next-session instructions in the plugin and project adapters', () => {
  const source = 'knowzcode/skills/finish/SKILL.md';
  const codex = 'plugins/knowzcode/skills/finish/SKILL.md';
  const gemini = 'knowzcode/.gemini/skills/knowzcode-finish/SKILL.md';
  const command = 'knowzcode/.gemini/commands/knowzcode/finish.toml';
  const adapters = read('knowzcode/knowzcode/platform_adapters.md');
  assert.equal(frontmatter(source).name, 'finish');
  assert.equal(frontmatter(codex).name, 'finish');
  assert.equal(frontmatter(gemini).name, 'knowzcode-finish');
  assert.equal(body(codex), body(source));
  assert.equal(body(gemini), body(source));
  for (const path of ['.agents/skills/knowzcode-finish/SKILL.md', gemini.slice('knowzcode/'.length)]) {
    assert.ok(adapters.includes(`#### ${path}\n\n\`\`\`markdown\n${read(gemini)}\`\`\``), path);
    assert.ok(read(SETUP).includes(path), path);
  }
  assert.ok(adapters.includes(read(command)));
  assert.ok(read(SETUP).includes('.gemini/commands/knowzcode/finish.toml'));
});

test('continue restores a run budget and can find a budget-paused Workstream', () => {
  const text = read(CONTINUE);
  assert.match(text, /\*\*Run Budget\*\*/, 'continue reads the Run Budget line');
  assert.match(text, /work\/references\/run-budget\.md/, 'continue loads the budget rules');
  assert.match(text, /\*\*Paused\*\*: budget/, 'continue recognises the pause marker');
  assert.match(text, /new budget[^\n]*(?:user's words|their words)/i, 'a new budget comes from the user, not from a flag continue cannot parse');
  assert.doesNotMatch(read(RUN_BUDGET), /Resume with `\/knowzcode:continue`/, 'the pause report does not tell the user to type a command that is hidden from the menu');
});

test('the work skill stays within its size ceiling', () => {
  // The skill body is carried in context for the whole run, so every byte is paid
  // for on every turn. Detail belongs in references/, loaded when a path needs it.
  const bytes = statSync(join(ROOT, WORK)).size;
  assert.ok(bytes <= 53500, `${WORK} is ${bytes} bytes; move detail to references/ instead of growing it past 53500`);
});

// --- /knowzcode:setup --refresh: update the copied framework without touching project work ---

const PROJECT_OWNED_ALWAYS = [
  'specs/',
  'journal/',
  'workgroups/',
  'handoffs/',
  'enterprise/',
  'knowzcode_project.md',
  'knowzcode_architecture.md',
  'knowzcode_orchestration.md',
  'user_preferences.md',
  'environment_context.md',
  'telemetry_config.md',
  'knowzcode_log.md',
  'knowzcode_tracker.md',
];

function refreshLists() {
  const text = read(REFRESH);
  const section = (heading) => {
    const match = new RegExp(`## ${heading}\\n([\\s\\S]*?)(?=\\n## |$)`).exec(text);
    assert.ok(match, `${REFRESH} has a "## ${heading}" section`);
    return [...match[1].matchAll(/^- `([^`]+)`/gm)].map(([, entry]) => entry);
  };
  return { framework: section('Framework files \\(refreshed\\)'), project: section('Project files \\(never touched\\)') };
}

test('setup offers --refresh and loads its reference', () => {
  const text = read(SETUP);
  assert.match(text, /--refresh/);
  assert.match(text, /references\/refresh\.md/);
  assert.match(frontmatter(SETUP).description, /refresh|update/i, 'the skill description lets a refresh request find the skill');
  assert.ok(exists(REFRESH), `${REFRESH} exists`);
});

test('every shipped framework entry is classified exactly once for a refresh', () => {
  const shipped = readdirSync(join(ROOT, 'knowzcode/knowzcode'), { withFileTypes: true })
    .filter((entry) => !['.npmignore', 'gitignore.template'].includes(entry.name))
    .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name));
  const { framework, project } = refreshLists();
  for (const entry of shipped) {
    const hits = Number(framework.includes(entry)) + Number(project.includes(entry));
    assert.equal(hits, 1, `${entry} must appear in exactly one refresh list (found in ${hits})`);
  }
  for (const entry of framework) {
    assert.ok(shipped.includes(entry), `${entry} is listed as a framework file but the plugin does not ship it`);
  }
});

test('a refresh never touches project work or project configuration', () => {
  const { framework, project } = refreshLists();
  for (const entry of PROJECT_OWNED_ALWAYS) {
    assert.ok(project.includes(entry), `${entry} is project-owned`);
    assert.ok(!framework.includes(entry), `${entry} must not be refreshed`);
  }
});

test('a refresh backs up what it replaces and records the new version', () => {
  const text = read(REFRESH);
  const copying = section(REFRESH, 'Copying');
  const backup = copying.indexOf('**Back up first.**');
  const copy = copying.indexOf('**Copy**');
  assert.ok(backup !== -1 && copy !== -1 && backup < copy, 'the backup step comes before the copy step');
  assert.match(copying, /\.refresh-backup\//, 'replaced files are kept in a backup directory');
  assert.match(copying, /Write `knowzcode\/\.knowzcode-version` last/, 'the version marker is written last');
  const before = section(REFRESH, 'Before copying');
  assert.match(before, /knowzcode\/journal\/\*\/\*\//, 'in-flight work is found from the journal');
  assert.ok(before.includes('knowzcode/workgroups/*.md'), 'and from local Workstream files, which is all a lean run has before Phase 3');
  assert.match(before, /newer than the plugin/i, 'a refresh does not silently downgrade');
  assert.match(text, /\.claude-plugin\/plugin\.json/, 'the plugin version comes from the manifest');
});

test('merge does not stamp a version onto framework files it left old', () => {
  assert.match(read(SETUP), /\*\*Merge\*\*[^\n]*never[^\n]*\.knowzcode-version/);
});

test('status reports a framework copy that is older than the plugin', () => {
  const text = read(STATUS);
  assert.match(text, /\.knowzcode-version/);
  assert.match(text, /\.claude-plugin\/plugin\.json/, 'status compares against the plugin manifest');
  assert.match(text, /\/knowzcode:setup --refresh/);
  for (const outcome of ['current', 'older', 'newer', 'unknown']) {
    assert.match(text, new RegExp(`Framework Version:[^\\n]*\\b${outcome}\\b`), `status has an outcome for a ${outcome} project version`);
  }
});

// --- /knowzcode:audit harness: audit the instructions the agents run under ---

test('audit offers a harness audit and loads its reference', () => {
  const text = read(AUDIT);
  assert.match(text, /\| \*\*harness\*\* \|/);
  assert.match(text, /references\/harness-audit\.md/);
  assert.ok(exists(HARNESS_AUDIT), `${HARNESS_AUDIT} exists`);
});

test('the harness audit names its inputs, its four checks, and stays read-only', () => {
  const text = read(HARNESS_AUDIT);
  for (const input of ['CLAUDE.md', 'AGENTS.md', 'knowzcode/user_preferences.md', 'knowzcode/knowzcode_orchestration.md']) {
    assert.ok(text.includes(input), `harness audit reads ${input}`);
  }
  const checks = section(HARNESS_AUDIT, 'Checks');
  for (const check of ['1. **Contradictions.**', '2. **Stale references.**', '3. **Emphasis and scaffolding', '4. **Redundant checks and standing cost.**']) {
    assert.ok(checks.includes(check), `harness audit has the check "${check}"`);
  }
  assert.match(checks, /`file:line`/, 'findings carry evidence');
  assert.match(text, /read-only and makes no edits/i);
  assert.match(text, /estimate/i, 'sizes are labelled as estimates, since the audit has no tool that measures bytes');
  assert.match(text, /\.claude-plugin\/plugin\.json/, 'the audit knows where the plugin version is');
  assert.match(read(AUDIT), /`harness`[^\n]*--persist/, 'the audit skill says whether --persist applies to a harness audit');
});

// --- Status does not load the relay reference for a project that does not use relay ---

test('status skips the relay reference when relay is not in use', () => {
  const text = read(STATUS);
  const step = /5\. \*\*Check Cross-Agent Relay\*\*([\s\S]*?)\n6\. \*\*/.exec(text);
  assert.ok(step, 'status has a relay step');
  const gate = step[1].indexOf('Relay: not configured');
  const load = step[1].indexOf('relay-execution.md');
  assert.ok(gate !== -1, 'the relay step has a one-line "Relay: not configured" result');
  assert.ok(load !== -1 && gate < load, 'the not-in-use check comes before the relay reference is read');
  assert.match(step[1].slice(0, load), /command -v/, 'an unused relay still gets the one cheap check that says whether a target CLI is installed');
});

// --- CI runs every mirror check ---

test('CI and npm test run the Codex mirror check and this contract', () => {
  const workflow = read('.github/workflows/validate.yml');
  assert.match(workflow, /node scripts\/sync-codex-relay-surfaces\.mjs --check/);
  assert.match(workflow, /node scripts\/build-antigravity-knowzcode\.mjs --check/);
  const scripts = JSON.parse(read('knowzcode/package.json')).scripts;
  assert.match(scripts['test:contracts'], /harness-polish-contract\.test\.mjs/);
  assert.match(scripts.test, /test:mirrors/);
  assert.match(scripts['test:mirrors'], /sync-codex-relay-surfaces\.mjs --check/);
});

// --- `auto` means the same thing on every host ---

test('lens and critic defaults are risk-triggered on Claude, Codex, and Gemini alike', () => {
  const hosts = {
    claude: read(WORK),
    codex: read('plugins/knowzcode/skills/work/SKILL.md'),
    gemini: read('knowzcode/.gemini/skills/knowzcode-work/SKILL.md'),
  };
  for (const [host, text] of Object.entries(hosts)) {
    assert.match(
      text,
      /lens-migrations[^\n]*only when the diff touches database schema, SQL, ORM mappings, migrations, or row-level-security policy/,
      `${host}: review_lenses auto dispatches the migrations lens only on a database diff`
    );
    assert.match(
      text,
      /three or more NodeIDs/,
      `${host}: spec_critics auto runs on a Change Set with three or more NodeIDs`
    );
    assert.match(text, /`all`[^\n]*--thorough|--thorough[^\n]*`all`/, `${host}: the full set stays available under all and --thorough`);
    assert.doesNotMatch(text, /`(?:spec_critics|review_lenses)` is not `off`/, `${host}: no leftover "anything but off" trigger`);
  }
  const explore = {
    claude: read('knowzcode/skills/explore/SKILL.md'),
    codex: read('plugins/knowzcode/skills/explore/SKILL.md'),
    gemini: read('knowzcode/.gemini/skills/knowzcode-explore/SKILL.md'),
  };
  for (const [host, text] of Object.entries(explore)) {
    assert.match(text, /three or more NodeIDs/, `${host}: explore planning runs critics on a plan of three or more NodeIDs`);
    assert.doesNotMatch(text, /`spec_critics` is not `off`|simplicity-critic`[^\n]*unless disabled/, `${host}: explore has no "anything but off" trigger`);
  }
  assert.doesNotMatch(hosts.gemini, /via `knowzcode-(?:analyst|architect|builder|closer)`/, 'Gemini does not force a subagent per phase');
  assert.match(hosts.gemini, /one fresh[^\n]*`knowzcode-reviewer`/i, 'Gemini keeps the one fresh independent reviewer');
});
