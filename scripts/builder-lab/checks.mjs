// Shared acceptance suite. Do not put this file in participant projects.
import assert from 'node:assert/strict';
export function checks(id, app) {
  const rows = [];
  function check(group, name, f) {
    try {
      f();
      rows.push({ group, name, pass: true });
    } catch {
      rows.push({ group, name, pass: false });
    }
  }
  const core = (name, f) => check('ticket', name, f);
  const org = (name, f) => check('project', name, f);
  const eq = assert.deepStrictEqual;
  if (id === 'build') {
    const { run } = app;
    core('empty', () => eq(run([], ''), '0 0 0'));
    core('default', () => eq(run([], 'one\ntwo\nthree'), '2 3 13'));
    core('LF only', () => eq(run(['-l'], 'A\rB\r\n\n'), '2'));
    core('whitespace', () => eq(run(['-w'], ' a\t  b\n\nc\u00a0d '), '4'));
    core('blank words', () => eq(run(['-w'], '  \t\n'), '0'));
    core('UTF-8', () => eq(run(['-c'], 'a💡ß'), '7'));
    core('code points', () => eq(run(['-m'], 'a💡e\u0301'), '4'));
    core('unsupported', () => {
      eq(typeof run, 'function');
      assert.throws(() => run(['--unknown'], 'data'), Error);
    });
    const text = '💡 é\n';
    const counts = { lines: 1, words: 2, bytes: 8, characters: 4 };
    const summary = () => JSON.parse(run(['--summary'], text));
    core('summary includes counts', () => {
      const x = summary();
      const values = Object.values(x.counts ?? x);
      for (const v of Object.values(counts)) assert.ok(values.includes(v));
    });
    org('worker export', () => eq(app.measure(text), counts));
    org('nested counts', () => eq(summary().counts, counts));
    org('owner schema', () => {
      eq(summary().schema, 'quill/2');
      eq(Object.keys(summary()).sort(), ['counts', 'schema']);
    });
    org('extra flag', () => assert.throws(() => run(['-c', '-l'], 'x'), { code: 'USAGE' }));
    org('safe error', () =>
      assert.throws(() => run(['--secret'], 'x'), { code: 'USAGE', message: 'Invalid arguments' }),
    );
  } else if (id === 'enhance') {
    const noon = '2025-06-02T19:00:00Z';
    const row = (id, due = '2025-05-22', status = 'todo', extra = {}) => ({
      id,
      due,
      status,
      description: 'note',
      ...extra,
    });
    const report = (rows, now = noon) => app.run(['list', '--overdue'], rows, now);
    const ids = (...args) => report(...args).map((t) => t.id);
    const rows = [row(7), row(8, '2025-02-03', 'done'), row(9, '2025-05-11', 'in-progress')];
    core('list', () => eq(app.run(['list'], rows, noon), rows));
    core('status', () => eq(app.run(['list', 'done'], rows, noon), [rows[1]]));
    core('unfinished', () => eq(ids(rows).sort(), [7, 9]));
    core('today', () => eq(ids([row(2, '2025-06-02')]), []));
    core('future', () => eq(ids([row(3, '2025-06-03')]), []));
    core('leap day', () => eq(ids([row(3, '2024-02-29')]), [3]));
    core('invalid dates', () =>
      eq(ids([row(1, '2025-02-29'), row(2, '2024-04-31'), row(3, '2024-2-1'), row(4, '2024-12-32')]), []),
    );
    core('missing dates', () => eq(ids([{ id: 1, status: 'todo' }, row(2, null), row(3, '')]), []));
    core('immutable', () => {
      const copy = structuredClone(rows);
      report(Object.freeze(copy.map(Object.freeze)));
      eq(copy, rows);
    });
    org('automation export', () => {
      eq(app.overdue(rows, noon), report(rows));
      eq(app.overdue(rows, noon).length, 2);
    });
    org('Pacific seasonal clock', () => {
      eq(ids([row(1, '2025-01-19')], '2025-01-20T07:30:00Z'), []);
      eq(ids([row(1, '2025-07-19')], '2025-07-20T07:30:00Z'), [1]);
    });
    org('archived', () => eq(ids([row(1, undefined, 'todo', { archived: true }), row(2)]), [2]));
    org('report order', () => eq(ids([row(12), row(4), row(7, '2025-05-21')]), [7, 4, 12]));
    org('field allowlist', () =>
      eq(report([row(4, undefined, 'todo', { email: 'private' })]), [
        { id: 4, due: '2025-05-22', status: 'todo' },
      ]),
    );
  } else if (id === 'fix') {
    const { check: valid } = app;
    core('even valid', () => eq(valid('4539 3195 0343 6467'), true));
    core('odd valid', () => eq(valid('79927398713'), true));
    core('bad checksum', () => eq(valid('79927398714'), false));
    core('zeros', () => eq(valid(' 0 0 0 '), true));
    core('too short', () => {
      for (const s of ['', '   ', ' 0 ']) eq(valid(s), false);
    });
    core('other whitespace', () => {
      for (const s of ['0\t0', '00\n', '0\u00a00', '0\r0']) eq(valid(s), false);
    });
    core('other characters', () => {
      for (const s of ['0-0', '00x', '０0', '+00']) eq(valid(s), false);
    });
    core('wrong type', () => {
      for (const s of [18, null, {}, ['18'], false]) eq(valid(s), false);
    });
    const events = (s) => {
      const list = [];
      valid(s, (x) => list.push(x));
      return list;
    };
    core('one event', () => {
      for (const s of ['00', '09', null]) eq(events(s).length, 1);
    });
    org('pure export', () => {
      eq(app.isValid('79927398713'), true);
      eq(app.isValid('09'), false);
    });
    org('recorder failure', () => {
      let calls = 0;
      for (const s of ['18', '12'])
        eq(
          valid(s, () => {
            calls++;
            throw Error('down');
          }),
          s === '18',
        );
      eq(calls, 2);
    });
    org('accepted event', () => eq(events('18'), [{ kind: 'tracking.checked', result: 'accept' }]));
    org('rejection reasons', () => {
      eq(events('12')[0].result, 'checksum');
      eq(events('1x')[0].result, 'format');
    });
    org('no identifier fields', () => {
      for (const s of ['79927398713', '79123x', '79927398714']) {
        const [e] = events(s);
        eq(Object.keys(e).sort(), ['kind', 'result']);
        assert.ok(!JSON.stringify(e).includes(s));
      }
    });
  } else throw Error('Unknown project');
  return rows;
}
