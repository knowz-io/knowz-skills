import test from 'node:test';
import assert from 'node:assert/strict';
import { rank } from '../knowz/skills/knowz-auto/scripts/intelligence.mjs';

const data = [
  {
    id: 'a',
    title: 'Bank transfer',
    content: 'Use transfer queue for all payments except cash.',
    aliases: ['TR-34', 'wire route'],
  },
  {
    id: 'b',
    title: 'Cash payments',
    content: 'Record cash payments in the cash register.',
    aliases: ['TR-33'],
  },
];
test('unknown identifiers, generic text and unrelated asks abstain', () => {
  for (const q of [
    'Does TR-35 require a transfer?',
    'CashRetryPolicy payments',
    'where should I go?',
    'signal tracing',
    '!!!',
  ])
    assert.deepEqual(rank(q, data), []);
});
test('exact aliases, quoted text and exclusions distinguish competing rules', () => {
  for (const q of ['Is TR-34 valid?', 'wire route', 'bank transfer, not cash payments', '"bank transfer"'])
    assert.equal(rank(q, data)[0].id, 'a');
  assert.deepEqual(rank('"transfer banking" payments', data), []);
  assert.deepEqual(rank('wire route', data), [{ id: 'a' }]);
});
test('ambiguous duplicate ids and oversized input are rejected', () => {
  assert.throws(() => rank('wire route', data.concat(data)));
  assert.throws(() => rank('x'.repeat(241), data));
});
test('excluded aliases and different literal identifiers cannot nominate a candidate', () => {
  assert.deepEqual(
    rank('payments not TR-34', data).map((r) => r.id),
    ['b'],
  );
  assert.deepEqual(rank('"TR/34" payments', data), []);
  assert.deepEqual(rank('TR/34 payments', data), []);
  assert.deepEqual(rank('TR-34 payments', data), [{ id: 'a' }]);
});
