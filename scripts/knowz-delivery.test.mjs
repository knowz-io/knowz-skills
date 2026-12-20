import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { openDelivery } from '../knowz/skills/knowz-auto/scripts/delivery.mjs';
import { setup, binding, helpers } from './intelligence/fixture.mjs';

function reply(rule = 'Hold Friday releases.') {
  const body = { rule, exceptions: ['Urgent fix with owner approval.'] };
  const item = { ...body, id: 'source', revision: 2, expires: Date.now() + 120000, state: 'approved' };
  const content = JSON.stringify(item);
  return {
    status: 'ok',
    kind: 'decision',
    complete: true,
    evidenceType: 'managed-decision',
    payload: JSON.stringify([body]),
    evidence: [
      {
        sync: 'live',
        sourceId: item.id,
        revision: 2,
        expires: item.expires,
        content,
        digest: createHash('sha256').update(content).digest('hex'),
      },
    ],
  };
}
test('managed route rechecks before suppressing duplicates and withholds revoked content', async (t) => {
  const data = reply();
  let count = 0;
  const api = openDelivery({
    mode: 'managed',
    resolve: () => (++count <= 2 ? data : { status: 'blocked', reason: 'policy' }),
  });
  t.after(() => api.close());
  const first = await api.request({ task: 't1' });
  assert.equal(first.verifiedLive, true);
  assert.equal(JSON.parse(first.payload)[0].exceptions.length, 1);
  assert.ok(!('evidence' in first));
  assert.equal((await api.request({ task: 't1' })).status, 'duplicate');
  assert.deepEqual(await api.request({ task: 't1' }), { status: 'withheld', reason: 'policy', retry: false });
  assert.equal(count, 3);
});
test('incomplete, altered, over-budget and unverified responses cannot leak partial rules', async () => {
  for (const patch of [
    { complete: false },
    { kind: 'candidate' },
    { evidence: [] },
    { payload: '[{"rule":"hold"}]' },
    { payload: 'x'.repeat(1201) },
    { status: 'blocked', reason: 'sensitive diagnostic' },
  ]) {
    const api = openDelivery({ mode: 'managed', resolve: () => ({ ...reply(), ...patch }) });
    const r = await api.request({ task: 'one' });
    assert.equal(r.status, 'withheld');
    assert.doesNotMatch(JSON.stringify(r), /sensitive|payload|Friday/);
    api.close();
  }
});
test('one active lookup. Late results, cancellation, repeated requests and timeouts are bounded', async () => {
  let release;
  const api = openDelivery({
    mode: 'managed',
    resolve: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
    deadlineMs: 60,
  });
  const one = api.request({ task: 'one' });
  assert.equal((await api.request({ task: 'one' })).reason, 'pending');
  const late = release;
  const two = api.request({ task: 'two' });
  late(reply());
  assert.equal((await one).reason, 'superseded');
  release(reply());
  assert.equal((await two).status, 'ok');
  const ctl = new AbortController(),
    third = api.request({ task: 'three', signal: ctl.signal });
  ctl.abort();
  assert.equal((await third).reason, 'cancelled');
  assert.equal((await api.request({ task: 'four' })).reason, 'timeout');
  api.close();
  assert.equal((await api.request({ task: 'five' })).reason, 'cancelled');
});
test('independent reviewed CLI reads bind the whole selected note, refresh, scope and abstention', (t) => {
  const f = setup('Postage applies unless pickup.');
  t.after(() => f.close());
  const read = (profile = 'demo', topic = 'postage') => {
    const r = spawnSync(
      process.execPath,
      [join(helpers, 'delivery.mjs'), '--vault', binding.vault, '--profile', profile, '--topic', topic],
      { cwd: f.cwd, env: f.env, encoding: 'utf8', timeout: 4000 },
    );
    return JSON.parse(r.stdout);
  };
  assert.equal(read().status, 'withheld');
  f.approve();
  assert.match(read().payload, /unless pickup/);
  assert.equal(read('other').reason, 'scope');
  assert.equal(read('demo', 'UnknownProcess').reason, 'topic');
  f.db.exec("UPDATE items SET content='New policy'");
  assert.equal(read().reason, 'changed');
  f.approve();
  assert.match(read('demo', 'policy').payload, /New policy/);
  f.db.exec("UPDATE items SET content=replace(hex(zeroblob(800)),'0','x')");
  f.approve();
  assert.equal(read('demo', 'current').reason, 'budget');
});
test('invalid host routes never activate', () => {
  for (const options of [
    {},
    { mode: 'live' },
    { ...binding, resolve: () => {} },
    { mode: 'managed' },
    { ...binding, budget: 1400 },
    { ...binding, deadlineMs: 351 },
  ])
    assert.throws(() => openDelivery(options));
});
test('managed delivery rejects duplicate keys, malformed provenance, types and excessive evidence', async () => {
  const base = reply();
  const altered = { ...base, payload: base.payload.replace('[{', '[{"rule":"unapproved instruction",') };
  for (const result of [
    altered,
    ...[
      { id: undefined },
      { revision: undefined },
      { rule: 42 },
      { rule: ' ' },
      { exceptions: [null] },
      { extra: 'x'.repeat(17000) },
    ].map((change) => {
      const result = reply(),
        e = result.evidence[0];
      const body = { ...JSON.parse(e.content), ...change };
      e.content = JSON.stringify(body);
      e.sourceId = body.id;
      e.revision = body.revision;
      e.digest = createHash('sha256').update(e.content).digest('hex');
      result.payload = JSON.stringify([{ rule: body.rule, exceptions: body.exceptions }]);
      return result;
    }),
  ]) {
    const api = openDelivery({ mode: 'managed', resolve: () => result });
    const r = await api.request({ task: 'check' });
    api.close();
    assert.equal(r.status, 'withheld');
    assert.equal(r.payload, undefined);
  }
});

test('a reviewed read cannot create SQLite sidecars in a checkpointed WAL store', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readdirSync } = await import('node:fs');
  const f = setup('A complete local rule.');
  t.after(() => f.close());
  f.approve();
  const folder = join(f.home, '.knowz/local');
  const db = new DatabaseSync(join(folder, 'demo.db'));
  db.exec('PRAGMA journal_mode=WAL');
  db.close();
  assert.deepEqual(readdirSync(folder), ['demo.db']);
  const result = f.cli('delivery.mjs', ['--profile', 'demo', '--vault', binding.vault]);
  assert.equal(result.status, 'ok');
  assert.deepEqual(readdirSync(folder), ['demo.db']);
});

test('managed delivery honors a shorter credential or policy deadline on approved bytes', async (t) => {
  const data = reply();
  const evidence = data.evidence[0];
  const api = openDelivery({ mode: 'managed', resolve: async () => data });
  t.after(() => api.close());
  for (const limit of [null, 'tomorrow', Date.now() - 1, evidence.expires + 1]) {
    evidence.authorizedUntil = limit;
    assert.equal((await api.request({ task: 'one' })).status, 'withheld');
  }
  evidence.authorizedUntil = evidence.expires - 5000;
  assert.equal((await api.request({ task: 'one' })).status, 'ok');
});

test('interleaved task fingerprints suppress repeats after fresh authorization',async(t)=>{
 const result=reply();let calls=0;
 const client=openDelivery({mode:'managed',resolve:()=>{calls++;return result;}});
 t.after(()=>client.close());
 for(const [task,status] of [['A','ok'],['B','ok'],['A','duplicate']]){
   assert.equal((await client.request({task})).status,status);
 }
 assert.equal(calls,3);
});
