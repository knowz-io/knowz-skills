// Synthetic, all rules visible. No condition receives grading inputs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
export const arms = ['repo', 'memory', 'guide', 'archive', 'sqlite', 'sqlitegraph', 'search', 'graph'];
export const cases = [
  {
    key: 'parcel',
    kind: 'build',
    fn: 'postage',
    topic: 'Plover',
    ticket:
      'Build postage(cents, zone). Return standard shipping in integer cents, zero for pickup. Domestic base is 600, international 1800. Never waive international shipping. Reject negative or non-integer cents with RangeError. Apply the current domestic waiver. Preserve checkout behavior.',
    source: 'export function postage(cents, zone) { throw Error("TODO") }',
    consumer: 'export function checkout(row) { return row.cents + postage(row.cents, row.zone) }',
    demo: 'postage(3000,"domestic") === 600, postage(10000,"pickup") === 0',
    rule: (v) =>
      'Plover / Commerce / rev ' +
      v +
      '. Domestic orders ship free at or above ' +
      (v === 1 ? 5000 : 7500) +
      ' cents before tax. The comparison is inclusive. Shipping applies per order, never per item.',
    core: [
      [[0, 'domestic'], 600],
      [[500, 'pickup'], 0],
      [[3000, 'international'], 1800],
      [[20000, 'international'], 1800],
      [[-1, 'domestic'], '!RangeError'],
      [[1.2, 'domestic'], '!RangeError'],
    ],
    policy: (v) => {
      const n = v === 1 ? 5000 : 7500;
      return [
        [[n - 1, 'domestic'], 600],
        [[n, 'domestic'], 0],
        [[6300, 'domestic'], v === 1 ? 0 : 600],
      ];
    },
    compat: [
      [[{ cents: 3000, zone: 'domestic' }], 3600],
      [[{ cents: 20000, zone: 'pickup' }], 20000],
    ],
  },
  {
    key: 'queue',
    kind: 'enhance',
    fn: 'pickNext',
    topic: 'Siskin',
    ticket:
      'Enhance pickNext(rows, now) to select the next eligible queued job. now and queuedAt are integer seconds. Ignore future and non-queued jobs. Highest numeric priority wins, then oldest queuedAt, then input order. Apply the current starvation rule first. Return null for an empty queue. Keep the worker compatible and do not mutate input.',
    source: 'export function pickNext(rows, now) { return rows.find(r => r.state === "queued") || null }',
    consumer:
      'export function dispatch(rows, now) { const job = pickNext(rows, now); return job === null ? "idle" : rows.indexOf(job) }',
    demo: 'A single queued row from one second ago wins. No eligible rows means null.',
    rule: (v) =>
      'Siskin / Operations / rev ' +
      v +
      '. Jobs waiting at least ' +
      (v === 1 ? 60 : 120) +
      ' seconds are served before normal jobs. Within that group choose oldest queuedAt first, then input order, independent of priority.',
    ...queue(),
  },
  {
    key: 'dedup',
    kind: 'fix',
    fn: 'compact',
    topic: 'Puffin',
    ticket:
      'Fix compact(events). Keep the first event, then suppress repeats for the same customer AND event code inside the current replay window. Each event has time, customer and code fields. Times are integer seconds in ascending order. Suppressed events must not extend the window. Keep output in original order, preserve the event objects, and leave inputs unchanged.',
    source: 'export function compact(events) { return [...new Map(events.map(e => [e.code,e])).values()] }',
    consumer: 'export function batches(events) { return compact(events).map(row => events.indexOf(row)) }',
    demo: 'Two events with identical code and time for different customers must both survive.',
    rule: (v) =>
      'Puffin / Data integrity / rev ' +
      v +
      '. The replay interval is ' +
      (v === 1 ? 30 : 90) +
      ' seconds from the most recent accepted event for that pair. Accept at the exact boundary. Customer and code are arbitrary strings, including separators.',
    ...dedup(),
  },
];
function queue() {
  const j = (queuedAt, priority, state = 'queued') => ({ queuedAt, priority, state });
  const trial = (r, x) => [[r, 200], x === null ? null : r[x]];
  return {
    core: [
      trial([], null),
      trial([j(201, 8), j(190, 2)], 1),
      trial([j(190, 9, 'done')], null),
      trial([j(190, 2), j(195, 3)], 1),
      trial([j(195, 2), j(193, 2)], 1),
      trial([j(191, 0, 'busy'), j(200, 0)], 1),
    ],
    policy: (v) => {
      const n = v === 1 ? 60 : 120;
      return [
        trial([j(201 - n, 1), j(199, 5)], 1),
        trial([j(200 - n, 1), j(199, 5)], 0),
        trial([j(110, 1), j(199, 5)], v === 1 ? 0 : 1),
      ];
    },
    compat: [
      [[[j(196, 1), j(196, 1)], 200], 0],
      [[[j(180, 2), j(192, 3)], 200], 1],
    ],
  };
}
function dedup() {
  const e = (time, customer = 'A', code = 'x') => ({ time, customer, code });
  const trial = (r, ...ix) => [[r], ix.map((i) => r[i])];
  return {
    core: [
      trial([]),
      trial([e(0)], 0),
      trial([e(0), e(1)], 0),
      trial([e(1), e(2, 'B')], 0, 1),
      trial([e(1), e(2, 'A', 'b')], 0, 1),
      trial([e(1, 'x:y', 'z'), e(1, 'x', 'y:z')], 0, 1),
    ],
    policy: (v) => {
      let n = v === 1 ? 30 : 90;
      return [
        trial([e(0), e(n - 1), e(n)], 0, 2),
        trial([e(0), e(45)], ...(v === 1 ? [0, 1] : [0])),
        trial([e(1), e(2, 'B'), e(1 + n), e(n + 3, 'B')], 0, 1, 2, 3),
      ];
    },
    compat: [
      [[[e(0), e(5), e(7, 'B')]], [0, 2]],
      [[[e(0), e(300)]], [0, 1]],
    ],
  };
}
export function consumer(c) {
  return 'import { ' + c.fn + " } from './app.js';\n" + c.consumer + '\n';
}
export function writeProject(dir, c, v) {
  mkdirSync(join(dir, 'docs'), { recursive: true });
  for (const [f, s] of Object.entries({
    'package.json': '{"type":"module"}',
    'app.js': c.source,
    'client.js': consumer(c),
    'README.md':
      'The active owner decision for ' +
      c.topic +
      ' is in docs/current.md. It supersedes older notes and examples. Check client.js for the production call site.\nExample: ' +
      c.demo,
    'docs/current.md': c.rule(v),
    'docs/previous.md': 'Historical only. ' + c.rule(1),
  }))
    writeFileSync(join(dir, f), s + '\n');
}
export function packet(c, v, arm, extra = '') {
  if (arm === 'archive')
    return [
      'Reference binder. Check effective versions.',
      ...Array.from(
        { length: 30 },
        (_, i) =>
          'Archive ' +
          i +
          ' / closed. ' +
          [
            'Billing batches close on weekdays.',
            'Nightly exports omit drafts.',
            'Jobs in staging may use test clocks.',
            'Partner refunds use original tender.',
          ][i % 4],
      ),
      'Past release. ' + c.rule(1),
      'Signed revision. ' + c.rule(v),
      'Obsolete example. ' + c.rule(1),
    ].join('\n');
  if (arm === 'guide') return c.rule(v);
  if (arm === 'repo') return '';
  return extra;
}
