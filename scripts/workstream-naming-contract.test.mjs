import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const LOOP = 'knowzcode/knowzcode/knowzcode_loop.md';
const SELF = 'scripts/workstream-naming-contract.test.mjs';

// The unit of work is a Workstream. Earlier releases called it a WorkGroup, and
// storage paths, shard types, and machine-readable fields and values keep that
// spelling, so existing projects, shared journals, and older plugin versions keep
// working with nothing to migrate.
const STABLE_NAMES = [
  'knowzcode/workgroups',
  'workgroups/',
  'workgroup-abandoned',
  'workgroup_id',
  'workgroup_linked',
  'no_active_workgroup',
  'accepted_workgroup',
  'WORKGROUP_MISMATCH',
  'authorize_workgroup_write',
  'write_workgroup',
  'writes.workgroup',
  'workgroup: false',
  "'workgroup'",
  // Handoff metadata, as regroup writes it and continue reads it.
  '**WorkGroupID:** {id or none}',
  '**WorkGroup File:** {path or none}',
  'WorkGroupID: none',
  'metadata: Created, WorkGroupID, WorkGroup File',
  // A value written into start-work shards.
  '{plan|investigation|workgroup|user_input|none}',
];

// The only prose that may still say "WorkGroup": the rule itself, and the user
// docs where they explain the folder name and the archived tracker's column.
// Mirrors under plugins/knowzcode/knowzcode/ share their source's allowance.
const EARLIER_TERM_LINES = new Map([
  [LOOP, 1],
  ['knowzcode/docs/understanding-knowzcode.md', 2],
]);

function allowance(file) {
  const mirrored = file.replace(/^plugins\/knowzcode\/knowzcode\//, 'knowzcode/knowzcode/');
  return EARLIER_TERM_LINES.get(file) ?? EARLIER_TERM_LINES.get(mirrored) ?? 0;
}

function shippedTextFiles() {
  return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((file) => /^(?:knowzcode|plugins|knowz|mcp-skills|scripts)\//.test(file))
    .filter((file) => existsSync(join(ROOT, file)))
    .filter((file) => /\.(md|mjs|js|json|toml|template|ya?ml)$|ignore$/.test(file))
    .filter((file) => file !== SELF && !file.startsWith('scripts/fixtures/'));
}

test('prose says Workstream; the earlier term survives only in stable names', () => {
  const overBudget = [];
  for (const file of shippedTextFiles()) {
    let text = read(file);
    for (const name of STABLE_NAMES) text = text.split(name).join('');
    const lines = text.split(/\r?\n/).filter((line) => /work[- _]?group/i.test(line));
    if (lines.length > allowance(file)) {
      overBudget.push(`${file}: ${lines.length} line(s), allowed ${allowance(file)}\n    ${lines[0].trim().slice(0, 160)}`);
    }
  }
  assert.deepEqual(overBudget, [], `Write "Workstream" in prose:\n${overBudget.join('\n')}`);
});

test('nothing written to disk is renamed', () => {
  // Renaming any of these needs a migration and breaks mixed plugin versions on a
  // shared journal. Do it as its own release, not as a wording change.
  const renamed = /workstreams\/|workstream-abandoned|workstream_id|workstream_linked|no_active_workstream|accepted_workstream|authorize_workstream_write|write_workstream|writes\.workstream|WORKSTREAM_MISMATCH|\bwsid\b|\*-abandoned/;
  const offenders = [];
  for (const file of shippedTextFiles()) {
    read(file)
      .split(/\r?\n/)
      .forEach((line, index) => {
        if (renamed.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim().slice(0, 140)}`);
      });
  }
  assert.deepEqual(offenders, [], `On-disk names and machine keys keep their spelling:\n${offenders.join('\n')}`);

  for (const file of ['knowzcode/knowzcode/gitignore.template', 'knowzcode/knowzcode/.gitignore']) {
    assert.ok(read(file).split(/\r?\n/).includes('workgroups/'), `${file} must ignore workgroups/`);
  }
});

test('writers and readers agree on the literal values they exchange', () => {
  const expectations = [
    // Handoff metadata: written by regroup and the handoff builder, read by continue.
    ['knowzcode/skills/regroup/SKILL.md', '**WorkGroupID:** {id or none}\n**WorkGroup File:** {path or none}'],
    ['plugins/knowzcode/skills/regroup/SKILL.md', '**WorkGroupID:** {id or none}\n**WorkGroup File:** {path or none}'],
    ['knowzcode/agents/handoff-builder.md', '**WorkGroupID:** {id or none}\n**WorkGroup File:** {path or none}'],
    ['knowzcode/skills/regroup/SKILL.md', '`WorkGroupID: none`'],
    ['plugins/knowzcode/skills/regroup/SKILL.md', '`WorkGroupID: none`'],
    ['knowzcode/skills/continue/SKILL.md', 'Handoff with WorkGroupID: none'],
    // Agent return keys the lead reads.
    ['knowzcode/agents/handoff-builder.md', '`workgroup_linked` (`yes` | `delegated_to_lead` | `no_active_workgroup`)'],
    // Written into start-work shards.
    ['knowzcode/skills/start-work/SKILL.md', '{plan|investigation|workgroup|user_input|none}'],
    // Terminal shard, wherever a reader selects active work.
    [LOOP, "'-(arc-completion|workgroup-abandoned)-'"],
    ['knowzcode/skills/continue/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['knowzcode/skills/status/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['knowzcode/skills/regroup/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['knowzcode/skills/start-work/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['knowzcode/skills/regroup-trigger/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['plugins/knowzcode/skills/status/SKILL.md', '`*-workgroup-abandoned-*.md`'],
    ['plugins/knowzcode/skills/continue/SKILL.md', '`arc-completion` or `workgroup-abandoned` shard'],
    ['plugins/knowzcode/skills/work/SKILL.md', '`arc-completion` or `workgroup-abandoned` shard'],
    ['knowzcode/.gemini/skills/knowzcode-continue/SKILL.md', '`arc-completion` or `workgroup-abandoned` shard'],
    ['knowzcode/.gemini/skills/knowzcode-status/SKILL.md', '`arc-completion` or `workgroup-abandoned` shard'],
  ];
  for (const [file, literal] of expectations) {
    assert.ok(read(file).replace(/\r\n/g, '\n').includes(literal), `${file} must keep the literal ${JSON.stringify(literal)}`);
  }
});

test('the loop defines a Workstream and lists the stable names', () => {
  const loop = read(LOOP);
  assert.match(loop, /A Workstream is one tracked unit of work/, 'knowzcode_loop.md must define the term');
  const rule = loop.split(/\r?\n/).find((line) => line.startsWith('**Stable names.**'));
  assert.ok(rule, 'knowzcode_loop.md must carry the stable-names rule');
  for (const name of ['`knowzcode/workgroups/`', '`workgroup-abandoned`', '`wgid`', '`workgroup_id`', '`WorkGroupID`', '`WorkGroup File`']) {
    assert.ok(rule.includes(name), `the stable-names rule must mention ${name}`);
  }
});

test('in-flight derivation from the loop works on a journal tree', () => {
  const blocks = [...read(LOOP).matchAll(/```bash\n([\s\S]*?)```/g)].map((match) => match[1]);
  const derive = blocks.filter((block) => block.includes('IN FLIGHT'));
  assert.equal(derive.length, 1, 'knowzcode_loop.md must have exactly one in-flight derivation block');

  const dir = mkdtempSync(join(tmpdir(), 'kc-naming-'));
  const stamp = '20260912T150000Z';
  for (const shard of [
    `kc-feat-open-20260912-150000/${stamp}-start-work-a1b2.md`,
    `kc-feat-done-20260912-150000/${stamp}-arc-completion-a1b2.md`,
    `kc-feat-dropped-20260912-150000/${stamp}-workgroup-abandoned-a1b2.md`,
    // Not a terminal shard type: only the two named types close a Workstream.
    `kc-feat-paused-20260912-150000/${stamp}-task-abandoned-a1b2.md`,
    `ungrouped/${stamp}-microfix-a1b2.md`,
  ]) {
    const path = join(dir, 'knowzcode/journal/2026-09', shard);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, '');
  }
  try {
    const inFlight = execFileSync('bash', ['-c', derive[0]], { cwd: dir, encoding: 'utf8' })
      .split('\n')
      .filter((line) => line.startsWith('IN FLIGHT'));
    assert.deepEqual(
      inFlight.map((line) => line.match(/kc-feat-[a-z]+/)[0]).sort(),
      ['kc-feat-open', 'kc-feat-paused'],
      `only arc-completion and workgroup-abandoned close a Workstream:\n${inFlight.join('\n')}`
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
