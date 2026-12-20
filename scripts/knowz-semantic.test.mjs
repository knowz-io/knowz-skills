import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, fingerprint } from '../knowz/skills/knowz-auto/scripts/semantic.mjs';
const r = {
  id: 'r',
  title: 'Cold storage',
  aliases: ['VaultTier'],
  content: 'Move inactive receipts to archival storage after sixty days.',
};
const hint = {
  digest: fingerprint(r),
  subject: 'old paperwork',
  facet: 'dormant invoice retention',
  phrases: ['where do old bills end up'],
};
test('expansion suggests references only and expires on source or alias change', () => {
  const idx = prepare([r], [hint]);
  assert.deepEqual(idx.search('old paperwork'), ['r']);
  assert.deepEqual(idx.search('MissingTier dormant invoice'), []);
  assert.deepEqual(idx.search('VaultTier dormant invoice'), ['r']);
  assert.deepEqual(idx.search('"old paperwork"'), []);
  assert.deepEqual(idx.search('old paperwork, not VaultTier'), []);
  for (const delta of [{ content: 'Changed' }, { aliases: [] }, { id: 'z' }, { title: 'updated' }])
    assert.deepEqual(prepare([{ ...r, ...delta }], [hint]).search('old paperwork'), []);
  idx.invalidate();
  assert.throws(() => idx.search('storage'));
});
test('hybrid packet excludes inferred answers, duplicate ids and mutable input', () => {
  assert.throws(() => prepare([r, r]));
  const item = { ...r };
  const index = prepare([item], [hint]);
  item.title = 'changed';
  assert.deepEqual(index.search('cold storage'), ['r']);
  assert.throws(() => index.search('x'.repeat(241)));
  assert.deepEqual(index.search('missing details'), []);
  assert.deepEqual(index.search('"storage'), []);
  assert.throws(() => prepare([r], [{ ...hint, facet: 'x'.repeat(12000) }]));
});

import { openEvidence } from '../knowz/skills/knowz-auto/scripts/semantic.mjs';
test('a response can only nominate a complete record in an active packet', () => {
  const idx = openEvidence([r], [hint]);
  const packet = idx.packet('old paperwork');
  assert.deepEqual(packet.records, [[1, r.title, r.aliases, r.content]]);
  assert.equal(packet.resolve(1), 'r');
  assert.equal(packet.resolve(0), null);
  assert.throws(() => packet.resolve('1'));
  assert.throws(() => packet.resolve(2));
  const empty = idx.packet('storage', { budget: 12 });
  assert.deepEqual(empty.records, []);
  assert.throws(() => empty.resolve(1));
  idx.invalidate();
  assert.throws(() => packet.resolve(1));
  assert.throws(() => idx.packet('storage'));
});

test('catalog is host opt-in, bounded, title-only and cannot bypass explicit identifiers', () => {
  const idx = openEvidence([r]);
  assert.throws(() => idx.catalog());
  assert.throws(() => idx.packet('bills', { routes: [1] }));
  const approved = openEvidence([r], [], { allowCatalog: true });
  assert.deepEqual(approved.catalog(), [[1, r.title, r.aliases]]);
  assert.equal(approved.packet('bills', { routes: [1] }).resolve(1), 'r');
  assert.throws(() => approved.packet('bills', { routes: [2] }));
  assert.throws(() => approved.packet('bills', { routes: [1, 1] }));
  assert.deepEqual(approved.packet('MissingPolicy bills', { routes: [1] }).records, []);
  approved.invalidate();
  assert.throws(() => approved.catalog());
});

test('exclude a competing rule without discarding the selected subject', () => {
  const idx = openEvidence([r, { ...r, id: 'other', title: 'Billing rate', aliases: ['RatePolicy'] }], [], {
    allowCatalog: true,
  });
  const one = idx.packet('discarding invoices, not RatePolicy', { routes: [2, 1] });
  assert.equal(one.resolve(1), 'r');
  assert.equal(one.records.length, 1);
  assert.equal(idx.packet('paperwork, not Cold storage', { routes: [1] }).records.length, 0);
});

test('an explicit comparison can include the named subject alongside the other identifier', () => {
  const a = { ...r, aliases: ['export.csv'] },
    b = { ...r, id: 'b', title: 'Other', aliases: ['other_cutoff'] };
  const idx = openEvidence([a, b], [], { allowCatalog: true });
  assert.equal(idx.packet('Does export.csv use other_cutoff or midnight?', { routes: [1] }).resolve(1), 'r');
  assert.equal(idx.packet('export.csv vs "unknown phrase"', { routes: [1] }).records.length, 0);
  assert.equal(idx.packet('UnknownReader or retry', { routes: [1] }).records.length, 0);
});

test('case transitions, quotes containing negatives, and dotted paths remain protected', () => {
  const idx = openEvidence([{ ...r, content: 'Do not retry.' }], [], { allowCatalog: true });
  for (const q of ['XMLParser retry', 'missing.config retry'])
    assert.deepEqual(idx.packet(q, { routes: [1] }).records, []);
  assert.equal(idx.packet('"do not retry"').resolve(1), 'r');
});

test('numbered quantities retain evidence written as prose without relaxing code ids', () => {
  const idx = openEvidence([{ ...r, content: 'Save every ten days after the first use.' }], [], {
    allowCatalog: true,
  });
  assert.equal(idx.packet('Is the 10-day rule active?', { routes: [1] }).resolve(1), 'r');
  for (const q of ['TR-55', '128-ERR', '"10-day"', 'v3.1'])
    assert.deepEqual(idx.packet(q, { routes: [1] }).records, []);
});
