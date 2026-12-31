import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES } from './build-claude-directory.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'knowz', 'skills', 'knowz-admin');
const CODEX = join(ROOT, 'plugins', 'knowz', 'skills', 'knowz-admin');
const list = dir => ['SKILL.md', ...readdirSync(join(dir, 'references')).sort().map(name => `references/${name}`)];
const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
const body = text => text.slice(text.indexOf('# Knowz administration'));
const slug = heading => heading.toLowerCase().replace(/[`*]/g, '').replace(/[^\w\- ]/g, '').trim().replace(/ /g, '-');

test('the Claude and Codex copies say the same thing', () => {
  assert.deepEqual(list(CODEX), list(SOURCE));
  assert.equal(body(read(CODEX, 'SKILL.md')), body(read(SOURCE, 'SKILL.md')));
  for (const file of list(SOURCE).slice(1)) assert.equal(read(CODEX, file), read(SOURCE, file), file);
});

test('every reference is routed from SKILL.md and every relative link resolves', () => {
  for (const file of list(SOURCE).slice(1)) assert.ok(read(SOURCE, 'SKILL.md').includes(`](${file})`), file);
  for (const file of list(SOURCE)) {
    for (const [, link] of read(SOURCE, file).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https:/.test(link)) continue;
      const [path, anchor] = link.split('#');
      const target = path ? join(SOURCE, dirname(file), path) : join(SOURCE, file);
      assert.ok(existsSync(target), `${file}: ${link}`);
      if (!anchor) continue;
      const headings = [...readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)].map(match => slug(match[1]));
      assert.ok(headings.includes(anchor), `${file}: ${link}`);
    }
  }
});

test('destructive and secret-handling rules stay in the entry file', () => {
  const skill = read(SOURCE, 'SKILL.md');
  for (const rule of ['Never pass `-y` before that yes', 'not a reason to destroy or reinstall',
    'Never ask for one in chat', 'Do not run `knowz login`', 'Do not guess a flag', 'approves the exact text']) {
    assert.ok(skill.includes(rule), rule);
  }
});

test('bug reports use the public tracker, and the unreleased route stays a stub', () => {
  const [today, stub] = read(SOURCE, 'references/bug-reports.md').split('## Stub: reporting from Knowz itself');
  assert.ok(stub, 'stub section');
  for (const rule of ['knowz-io/knowz-issues', 'security@knowz.io', 'Approval first.', 'home folder paths']) {
    assert.ok(today.includes(rule), rule);
  }
  assert.match(stub, /Not available yet/);
  assert.match(stub, /Do not run or call anything in it/);
  for (const file of list(SOURCE)) {
    const text = file.endsWith('bug-reports.md') ? today : read(SOURCE, file);
    assert.doesNotMatch(text, /knowz bug|support\/reports/, file);
  }
});

test('the skill is text only and stays out of the Claude directory package until it is listed there', () => {
  for (const file of list(SOURCE)) assert.match(file, /\.md$/);
  assert.deepEqual(readdirSync(SOURCE).sort(), ['SKILL.md', 'references']);
  assert.ok(!FILES.some(file => file.includes('knowz-admin')));
});

test('admin can size and verify automatic transcription on supported installations', () => {
  assert.match(read(SOURCE, 'SKILL.md'), /transcription/i);
  const config = read(SOURCE, 'references/configuration.md');
  for (const term of ['Speech scaling', 'MaxConcurrentJobs', 'Auto', 'Serial', 'per worker',
    'KNOWZ_WORKER_MAX_CONCURRENCY', 'KNOWZ_WORKER_CPU_LIMIT', 'KNOWZ_WORKER_MEM_LIMIT',
    'restart', 'queue wait']) assert.ok(config.includes(term), term);
});
