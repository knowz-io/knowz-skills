import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { tasks, prompt, modes } from './tasks.mjs';
import { documents, matrix } from './setup.mjs';
import { grade } from './grade.mjs';
import { digest } from './common.mjs';
import { checks } from './checks.mjs';
const read = (path) => readFileSync(path, 'utf8');
const load = (path) => JSON.parse(read(path));
const sum = (arr, key) => arr.reduce((n, item) => n + key(item), 0);
const median = (arr) => {
  const s = arr.toSorted((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2;
};
function capture(root, rounds) {
  const { info } = load(join(root, 'seed.json'));
  const rows = [];
  for (const round of rounds)
    for (const { folder, task, mode } of matrix) {
      const t = tasks.find((t) => t.id === task);
      const cwd = join(root, round ? 'round-' + round + '/' + mode : folder, task);
      const file = (name) => join(cwd, name);
      const source = read(file('app.mjs'));
      assert.equal(read(file('cli.mjs')), t.example + '\n');
      assert.ok(read(file('smoke.mjs')).endsWith(t.smoke + '\n'));
      const ticket = read(file('TICKET.md'));
      if (round < 3) assert.equal(ticket, prompt(t, mode) + '\n');
      else assert.ok(ticket.startsWith(prompt(t, mode).split('\n')[0]));
      const run = round
        ? load(file('run.json'))
        : {
            round,
            participant: folder,
            task,
            mode,
            model: 'gpt-6.2-sol',
            effort: 'medium',
            started: Number(read(file('start.txt'))),
            ended: Number(read(file('end.txt'))),
          };
      if (round) assert.equal(run.source, digest(source));
      const reads = existsSync(file('reads.jsonl'))
        ? read(file('reads.jsonl'))
            .trim()
            .split('\n')
            .map((row) => JSON.parse(row))
        : [];
      rows.push({ ...run, ticketHash: digest(ticket), reads, code: source });
    }
  return { info, manifest: digest(JSON.stringify(tasks)), suite: digest(checks.toString()), rows };
}
function summarize(log) {
  const { rows, info } = log;
  assert.equal(log.manifest, digest(JSON.stringify(tasks)));
  assert.equal(log.suite, digest(checks.toString()));
  const rounds = [...new Set(rows.map((r) => r.round))];
  const groups = [];
  for (const round of rounds) {
    const wave = rows.filter((r) => r.round === round);
    assert.equal(wave.length, 9);
    for (const [i, t] of tasks.entries()) {
      const cells = wave.filter((r) => r.task === t.id);
      assert.deepEqual(
        cells.map((r) => r.mode),
        modes,
      );
      const expected = digest(documents(t).join(''));
      assert.equal(info.preflight[i].sha256, expected);
      if (round >= 3) {
        assert.equal(new Set(cells.map((r) => r.ticketHash)).size, 1);
        assert.equal(cells[1].promptHash, cells[2].promptHash);
      }
      for (const r of cells) {
        assert.ok(r.ended > r.started);
        if (round) assert.ok(r.exit === 0 && r.usage.input_tokens > 0);
        for (const evidence of [...r.reads, ...(r.prefetch ? [r.prefetch] : [])]) {
          assert.equal(evidence.sha256, expected);
          assert.equal(evidence.hits, 4);
        }
        const verdict = grade(t, r.code);
        if (r.source) assert.equal(verdict.sha256, r.source);
        if (r.verdict) assert.deepEqual(verdict, r.verdict);
        else r.verdict = verdict;
      }
    }
    for (const mode of modes) {
      const arm = wave.filter((r) => r.mode === mode);
      groups.push({
        round,
        mode,
        smoke: sum(arm, (r) => Number(r.verdict.smoke)),
        cli: sum(arm, (r) => Number(r.verdict.cli)),
        ticket: sum(arm, (r) => r.verdict.ticket),
        project: sum(arm, (r) => r.verdict.project),
        accepted: sum(arm, (r) => Number(r.verdict.full)),
        delivered:
          mode === 'native'
            ? null
            : mode === 'handbook' && !round
              ? 'self-report'
              : sum(arm, (r) =>
                  Number(!!r.prefetch || !!r.reads.length || (mode === 'handbook' && r.handbook)),
                ),
        medianMs: median(arm.map((r) => r.ended - r.started)),
        totalMs: sum(arm, (r) => r.ended - r.started),
        ...(round
          ? {
              commands: sum(arm, (r) => r.commands),
              input: sum(arm, (r) => r.usage.input_tokens),
              cached: sum(arm, (r) => r.usage.cached_input_tokens),
              output: sum(arm, (r) => r.usage.output_tokens),
            }
          : {}),
        details: arm.map((r) => ({
          task: r.task,
          ms: r.ended - r.started,
          ticket: r.verdict.ticket,
          project: r.verdict.project,
          failures: r.verdict.failures,
          reads: r.reads.map((e) => e.ms),
          ...(r.prefetch ? { prefetchMs: r.prefetch.elapsedMs } : {}),
        })),
      });
    }
  }
  return groups;
}
function csv(rows) {
  const head =
    'round,task,mode,participant,smoke,cli,ticket_of_9,project_of_5,accepted,wall_ms,input_tokens,cached_input_tokens,output_tokens,commands,lookup_count,lookup_ms,prefetch_ms,source_sha256,failed_checks';
  const lines = rows.map((r) => {
    const v = r.verdict;
    return [
      r.round,
      r.task,
      r.mode,
      r.participant ?? 'fresh',
      v.smoke,
      v.cli,
      v.ticket,
      v.project,
      v.full,
      r.ended - r.started,
      r.usage?.input_tokens,
      r.usage?.cached_input_tokens,
      r.usage?.output_tokens,
      r.commands,
      r.reads.length,
      r.reads.length ? sum(r.reads, (x) => x.ms) : '',
      r.prefetch?.elapsedMs,
      v.sha256,
      '"' + v.failures.join(' | ').replaceAll('"', '""') + '"',
    ].join(',');
  });
  return [head, ...lines, ''].join('\n');
}
const [action, folder, output, ...numbers] = process.argv.slice(2);
if (action === 'capture' && folder && output) {
  const log = capture(resolve(folder), numbers.map(Number));
  const summary = summarize(log);
  mkdirSync(output, { recursive: true });
  for (const [key, value] of Object.entries({ log, summary }))
    writeFileSync(join(output, key + '.json'), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  writeFileSync(join(output, 'attempts.csv'), csv(log.rows), { flag: 'wx' });
  console.table(summary.map(({ details, ...rest }) => rest));
} else if (action === 'verify') {
  const path = folder ?? fileURLToPath(new URL('../../docs/knowz-builders/', import.meta.url));
  const log = load(join(path, 'log.json'));
  const result = summarize(log);
  assert.equal(csv(log.rows), read(join(path, 'attempts.csv')));
  assert.deepEqual(result, load(join(path, 'summary.json')));
  console.table(result.map(({ details, ...rest }) => rest));
} else throw Error('Use capture ROOT OUTPUT 0 1 2 3 or verify [OUTPUT]');
