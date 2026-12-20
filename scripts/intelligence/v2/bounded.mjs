import { readFileSync, mkdtempSync, rmSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { invoke } from '../../decision-lab/agents.mjs';
import {
  fingerprint,
  openEvidence,
  readerInstruction,
  routeInstruction,
} from '../../../knowz/skills/knowz-auto/scripts/semantic.mjs';
const [input, dir, agent, mode, consent] = process.argv.slice(2);
if (
  consent !== '--synthetic-only' ||
  !['claude', 'codex'].includes(agent) ||
  !['single', 'batch', 'routed', 'recheck'].includes(mode)
)
  throw Error('synthetic-only study');
const { records, cases } = JSON.parse(readFileSync(input));
const routed = mode === 'routed' || mode === 'recheck';
const hints = routed
  ? []
  : JSON.parse(readFileSync(join(dir, 'compile-codex.json'))).result.map(([n, subject, facet, phrases]) => ({
      digest: fingerprint(records[n - 1]),
      subject,
      facet,
      phrases: Array.isArray(phrases) ? phrases : [],
    }));
const host = openEvidence(records, hints, { allowCatalog: routed });
let routes;
if (mode === 'recheck') routes = JSON.parse(readFileSync(join(dir, 'routes-' + agent + '.json'))).routes;
else if (routed) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'knowz-directory-')));
  try {
    const catalog = JSON.stringify(host.catalog());
    const prompt =
      'No tools, files or network. ' +
      routeInstruction +
      ' Return JSON only, an array of ' +
      cases.length +
      ' arrays of integers, exactly one array per independent question in order. Directory\n' +
      catalog +
      '\nQuestions\n' +
      JSON.stringify(cases.map((c) => c.query));
    const start = Date.now();
    const { text, ...usage } = await invoke(agent, cwd, prompt);
    routes = JSON.parse(
      text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim(),
    );
    if (!Array.isArray(routes) || routes.length !== cases.length) throw Error('Invalid directory response');
    writeFileSync(
      join(dir, 'routes-' + agent + '.json'),
      JSON.stringify({ ms: Date.now() - start, usage, routes, bytes: Buffer.byteLength(catalog) }) + '\n',
      { flag: 'wx' },
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
const groups =
  mode === 'single'
    ? cases.slice(0, 12).map((_, i) => [i])
    : Array.from({ length: Math.ceil(cases.length / 20) }, (_, i) =>
        cases.slice(i * 20, i * 20 + 20).map((_, j) => 20 * i + j),
      );
for (const group of groups) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'knowz-packets-')));
  try {
    const calls = group.map((i) => host.packet(cases[i].query, { routes: routes?.[i] }));
    const tasks = calls.map(({ records }, j) => [cases[group[j]].query, records]);
    const prompt =
      'No tools, no files, no network. ' +
      readerInstruction +
      ' Each independent question has its OWN list of records as [number,title,aliases,body]. Use only that list. Return a JSON array of ' +
      group.length +
      ' integers in order. JSON only.\n' +
      JSON.stringify(tasks);
    const start = Date.now();
    const { text, ...usage } = await invoke(agent, cwd, prompt);
    const ms = Date.now() - start;
    const picks = JSON.parse(
      text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim(),
    );
    if (!Array.isArray(picks) || picks.length !== group.length) throw Error('Invalid response');
    const result = calls.map((c, i) => c.resolve(picks[i]));
    const sizes = tasks.map(([, items]) => Buffer.byteLength(JSON.stringify(items)));
    writeFileSync(
      join(dir, mode + '-' + agent + '-' + group[0] + '.json'),
      JSON.stringify({ group, ms, usage, picks, result, sizes }) + '\n',
      { flag: 'wx' },
    );
    console.log(mode, agent, group[0], ms);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
