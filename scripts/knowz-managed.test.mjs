import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync, readdirSync, mkdtempSync, rmSync, chmodSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { openManaged } from '../knowz/skills/knowz-auto/scripts/managed.mjs';
import { openDelivery } from '../knowz/skills/knowz-auto/scripts/delivery.mjs';

const hash = (s) => createHash('sha256').update(s).digest('hex');
function signed(d) {
  const content = JSON.stringify(d);
  return { content, digest: hash(content), expires: d.expires };
}
function fixture() {
  const now = Date.now();
  const identity = {
    version: 1,
    client: 'test-agent',
    bindingId: randomUUID(),
    repositoryId: randomUUID(),
    tenantId: randomUUID(),
    vaultId: randomUUID(),
    scopeEpoch: hash('epoch'),
    canReadDecision: true,
    canShareDecision: true,
    canSyncMetadata: true,
    expires: now + 900000,
  };
  const id = randomUUID();
  const retrieve = signed({
    authority: 'mandatory',
    checks: ['Test'],
    exceptions: ['Manager approval'],
    expires: now + 600000,
    id,
    owner: randomUUID(),
    project: identity.repositoryId,
    revision: 1,
    rule: 'Keep primary read only',
    schema: 'knowz.decision.v1',
    sensitivity: 'normal',
    source: id + '@1',
    starts: now - 20,
    state: 'approved',
    supersedes: null,
    tenant: identity.tenantId,
    uses: ['agent-context'],
    vault: identity.vaultId,
  });
  return { identity, permissions: { available: true }, retrieve };
}
function rig(t, f = fixture()) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'managed-')));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const item = JSON.parse(f.retrieve.content);
  const seen = [],
    invalidations = [];
  const env = { time: item.starts + 25 };
  const opts = {
    ...f.identity,
    origin: 'https://example.invalid',
    directory,
    credential: async () => 'synthetic-token',
    now: () => env.time,
    invalidate: (reason) => invalidations.push(reason),
    fetch: async (url, init) => {
      const route = url.split('/repository/')[1];
      seen.push({ route, url, ...init });
      const reply =
        route === 'capabilities'
          ? f.identity
          : route === 'preview'
            ? f.permissions
            : route.startsWith('decisions/')
              ? f.retrieve
              : env.reply;
      return reply instanceof Response ? reply : Response.json(reply);
    },
  };
  function connect(overrides = {}) {
    const c = openManaged({ ...opts, ...overrides });
    t.after(() => c.close());
    return c;
  }
  function page(previous = null, revision = 1, operation = 'upsert') {
    const digest = operation === 'delete' ? null : f.retrieve.digest;
    const state = hash([item.id, revision, digest ?? 'deleted'].join('|'));
    const event = {
      operation,
      revision,
      digest,
      itemId: item.id,
      eventId: hash(operation + '|' + state),
      expires: digest ? item.expires : null,
    };
    return {
      version: 1,
      scopeEpoch: f.identity.scopeEpoch,
      state,
      previous,
      events: [event],
      cursor: randomUUID(),
      expires: env.time + 20000,
    };
  }
  const cursors = () => seen.filter((r) => r.method === 'POST').map((r) => JSON.parse(r.body).cursor);
  const sqlite = () =>
    join(
      directory,
      readdirSync(directory).find((x) => x.endsWith('.sqlite')),
    );
  return { connect, opts, f, item, env, seen, invalidations, cursors, sqlite, page };
}
function withheld(result, reason) {
  assert.deepEqual(result, { status: 'withheld', retry: false, reason: reason ?? result.reason });
}

if (process.env.B_WIRE)
  test('v1 captured producer bytes pass delivery, continuation and same-revision withdrawal', async (t) => {
    const { connect, f, item, env, cursors } = rig(t, JSON.parse(readFileSync(process.env.B_WIRE)));
    const c = connect();
    assert.equal((await c.resolver([item])()).status, 'ok');
    env.reply = f.sync;
    assert.equal((await c.pull(item.id)).operation, 'upsert');
    env.reply = f.revocation;
    assert.equal((await c.pull(item.id)).operation, 'delete');
    assert.deepEqual(cursors(), [null, f.sync.cursor]);
    withheld(await c.resolver([item])(), 'unsynced');
  });

test('live delivery is scoped and bounded, rechecks grants and emits only complete rule units', async (t) => {
  const { connect, item, seen, opts, f } = rig(t);
  const c = connect({ directory: undefined });
  const api = openDelivery({ mode: 'managed', resolve: c.resolver([item]) });
  t.after(() => api.close());
  const result = await api.request({ task: 'one' });
  assert.equal(result.verifiedLive, true);
  assert.deepEqual(JSON.parse(result.payload), [{ rule: item.rule, exceptions: item.exceptions }]);
  assert.deepEqual(
    seen.map((x) => x.route),
    ['capabilities', 'preview', 'decisions/' + item.id, 'capabilities'],
  );
  for (const request of seen) {
    assert.equal(request.url, opts.origin + '/api/v1/agent-access/repository/' + request.route);
    assert.deepEqual(request.headers, {
      Authorization: 'KnowzAgent synthetic-token',
      'X-Knowz-Binding': opts.bindingId,
      'X-Knowz-Agent': opts.client,
    });
    assert.equal(request.redirect, 'error');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.cache, 'no-store');
  }
  f.identity.canShareDecision = false;
  withheld(await api.request({ task: 'one' }), 'denied');
  assert.equal(seen.length, 5);
  f.identity.canShareDecision = true;
  withheld(await c.resolver([item])({ budget: 5 }), 'budget');
  assert.throws(() => c.resolver([item, item]));
  for (const origin of [
    'http://api.invalid',
    'https://example.invalid/api',
    'https://user:pw@example.invalid',
  ])
    assert.throws(() => openManaged({ ...opts, origin }));
});
test('no union of grants, no partial decision, and no fallback on authority changes', async (t) => {
  const { connect, f, item, opts, seen, invalidations } = rig(t);
  f.identity.canSyncMetadata = false;
  withheld(await connect().pull(item.id), 'denied');
  assert.equal(seen.length, 1);
  f.permissions.available = false;
  withheld(await connect().resolver([item])(), 'denied');
  f.permissions.available = true;
  const c = connect({
    fetch: (url, init) => {
      if (url.includes('/decisions/')) f.identity.scopeEpoch = hash('rotated');
      return opts.fetch(url, init);
    },
  });
  withheld(await c.resolver([item])(), 'scope');
  withheld(await connect().resolver([item, { ...item, id: randomUUID() }])(), 'selection');
  assert.equal(invalidations.length, 4);
  f.identity.tenantId = randomUUID();
  withheld(await c.resolver([item])(), 'scope');
});
test('valid digests alone cannot authorize wrong scope, revision, schema, encoding, time or use', async (t) => {
  const { connect, f, item, env } = rig(t);
  const resolve = connect().resolver([item]);
  for (const diff of [
    { owner: randomUUID() },
    { id: randomUUID() },
    { vault: randomUUID() },
    { project: randomUUID() },
    { tenant: randomUUID() },
    { revision: 2 },
    { source: item.id + '@0' },
    { rule: 'a\u0301' },
    { checks: [] },
    { exceptions: [' '] },
    { authority: 'draft' },
    { uses: ['archive'] },
    { sensitivity: 'high' },
    { expires: env.time },
    { starts: env.time + 1 },
    { extra: 1 },
  ]) {
    f.retrieve = signed({ ...item, ...diff });
    withheld(await resolve());
  }
  f.retrieve = { ...signed(item), digest: hash('wrong') };
  withheld(await resolve());
  f.retrieve = { ...signed(item), expires: item.expires + 1 };
  withheld(await resolve());
  f.retrieve = signed({ ...item, revision: 2, supersedes: 1 });
  assert.equal((await resolve()).status, 'ok');
  f.retrieve = signed(item);
  withheld(await resolve(), 'unsynced');
});

test('private cursor survives restart, deduplicates, honors same-revision tombstones and accepts new approvals', async (t) => {
  const { connect, opts, item, env, page, cursors, sqlite, invalidations } = rig(t);
  const first = connect();
  const snapshot = (env.reply = page());
  assert.deepEqual(await first.pull(item.id), { status: 'ok', revision: 1, operation: 'upsert' });
  first.close();
  assert.equal(statSync(sqlite()).mode & 0o777, 0o600);
  const bytes = readFileSync(sqlite());
  for (const secret of ['synthetic-token', opts.client, opts.bindingId, opts.tenantId, item.id, item.rule])
    assert.ok(!bytes.includes(secret));
  const c = connect();
  const duplicate = (env.reply = page(snapshot.state));
  assert.equal((await c.pull(item.id)).operation, 'unchanged');
  const noChange = (env.reply = { ...page(snapshot.state), events: [] });
  assert.equal((await c.pull(item.id)).operation, 'unchanged');
  env.reply = page(snapshot.state, 1, 'delete');
  assert.equal((await c.pull(item.id)).operation, 'delete');
  assert.deepEqual(cursors(), [null, snapshot.cursor, duplicate.cursor, noChange.cursor]);
  assert.deepEqual(invalidations, ['upsert', 'delete']);
  withheld(await c.resolver([item])(), 'unsynced');
  env.reply = page();
  withheld(await c.pull(item.id), 'unsynced');
  env.reply = page(null, 2);
  assert.equal((await c.pull(item.id)).revision, 2);
  chmodSync(opts.directory, 0o755);
  assert.throws(() => connect());
});
test('clock rollback, cursor expiration, binding and epoch changes never reuse an old continuation', async (t) => {
  const { connect, item, env, page, cursors, f } = rig(t);
  const c = connect();
  async function snapshot(who = c) {
    env.reply = page();
    assert.equal((await who.pull(item.id)).operation, 'upsert');
  }
  await snapshot();
  env.time += 21000;
  await snapshot();
  env.time--;
  withheld(await connect().pull(item.id), 'expired');
  env.time++;
  await snapshot();
  f.identity.scopeEpoch = hash('new');
  await snapshot();
  f.identity.bindingId = randomUUID();
  await snapshot(connect({ bindingId: f.identity.bindingId }));
  assert.deepEqual(cursors(), Array(5).fill(null));
});

test('deny, conflict, oversized replies, missing credentials, network loss and timeout invalidate before explicit retry', async (t) => {
  const { connect, item, env, page, cursors, invalidations } = rig(t);
  for (const [failure, reason] of [
    [{ fetch: async () => new Response(null, { status: 403 }) }, 'denied'],
    [{ fetch: async () => new Response(null, { status: 404 }) }, 'denied'],
    [{ fetch: async () => Response.json('X'.repeat(100001)) }, 'invalid'],
    [{ credential: () => null }, 'denied'],
    [
      {
        fetch: async () => {
          throw Error('sensitive details');
        },
      },
      'unavailable',
    ],
    [{ fetch: async () => new Promise(() => {}) }, 'timeout'],
    [{ credential: async () => new Promise(() => {}) }, 'timeout'],
  ]) {
    const c = connect();
    env.reply = page();
    assert.equal((await c.pull(item.id)).operation, 'upsert');
    assert.equal(cursors().at(-1), null);
    withheld(await connect(failure).pull(item.id, { deadlineMs: 50 }), reason);
    assert.equal(invalidations.at(-1), reason);
  }
  const c = connect();
  env.reply = page();
  await c.pull(item.id);
  env.reply = new Response(null, { status: 409 });
  withheld(await c.pull(item.id), 'unsynced');
  env.reply = page();
  assert.equal((await c.pull(item.id)).operation, 'upsert');
  assert.equal(cursors().at(-1), null);
});
test('reject foreign, forged, incomplete and expired pages without advancing positions', async (t) => {
  const { connect, env, item, page, cursors } = rig(t);
  const c = connect();
  for (const patch of [
    { events: [] },
    { scopeEpoch: hash('other') },
    { version: 2 },
    { state: hash('forged') },
    { expires: env.time },
    { cursor: 'bad' },
    { previous: hash('wrong') },
    { events: [{ ...page().events[0], itemId: randomUUID() }] },
    { events: [{ ...page().events[0], eventId: hash('wrong') }] },
    { events: [{ ...page().events[0], expires: env.time }] },
    page(null, 1, 'delete'),
    { events: [...page().events, ...page().events] },
  ]) {
    env.reply = { ...page(), ...patch };
    withheld(await c.pull(item.id));
    assert.equal(cursors().at(-1), null);
  }
});

test('delayed responses and overlapping workers cannot clobber a newer checkpoint', async (t) => {
  const { connect, opts, env, item, page, cursors } = rig(t);
  const c = connect();
  const snap = (env.reply = page());
  await c.pull(item.id);
  const sent = Promise.withResolvers(),
    resume = Promise.withResolvers();
  const slow = connect({
    fetch: async (url, init) => {
      if (init.method !== 'POST') return opts.fetch(url, init);
      sent.resolve();
      await resume.promise;
      return Response.json(page(snap.state, 3));
    },
  });
  const result = slow.pull(item.id);
  await sent.promise;
  withheld(await slow.pull(item.id), 'busy');
  const newer = (env.reply = page(snap.state, 2));
  assert.equal((await c.pull(item.id)).revision, 2);
  resume.resolve();
  withheld(await result, 'changed');
  env.reply = page(newer.state, 2);
  assert.equal((await c.pull(item.id)).operation, 'unchanged');
  assert.equal(cursors().at(-1), newer.cursor);
});

test('SQLite interruption between position and generation updates rolls back both and permits restart', async (t) => {
  const { connect, item, env, page, sqlite, cursors } = rig(t);
  const c = connect();
  const snap = (env.reply = page());
  await c.pull(item.id);
  const db = new DatabaseSync(sqlite());
  t.after(() => db.close());
  db.exec(
    "CREATE TRIGGER interruption BEFORE UPDATE ON scope BEGIN SELECT RAISE(ABORT,'simulated fault'); END;",
  );
  env.reply = page(snap.state, 2);
  withheld(await c.pull(item.id));
  c.close();
  db.exec('DROP TRIGGER interruption');
  assert.equal((await connect().pull(item.id)).revision, 2);
  assert.deepEqual(cursors(), [null, snap.cursor, snap.cursor]);
});
test('producer may shorten the delivery deadline but never extend the decision', async (t) => {
  const { connect, item, f, env } = rig(t);
  const resolve = connect().resolver([item]);
  f.retrieve.expires = env.time + 100;
  const result = await resolve();
  assert.equal(result.evidence[0].authorizedUntil, f.retrieve.expires);
  assert.equal(result.evidence[0].expires, item.expires);
  env.time += 100;
  withheld(await resolve(), 'expired');
});
test('ambiguous envelopes, invalid text and quarantine failure fail closed', async (t) => {
  const { connect, f, item } = rig(t);
  const json = JSON.stringify(f.identity);
  for (const data of [
    json.replace('{', '{"version":2,'),
    json.replace('{', '{"\\u0076ersion":2,'),
    Buffer.from([255]),
  ]) {
    const c = connect({
      fetch: async () => new Response(data, { headers: { 'Content-Type': 'application/json' } }),
    });
    withheld(await c.resolver([item])());
  }
  const c = connect({
    invalidate: () => {
      throw Error('host unavailable');
    },
    credential: () => null,
  });
  withheld(await c.pull(item.id), 'unavailable');
  withheld(await c.pull(item.id), 'inactive');
});

test('expired approval keeps a valid continuation only to obtain the withdrawal', async (t) => {
  const { connect, item, env, page, cursors, invalidations } = rig(t);
  const c = connect();
  const snapshot = page();
  snapshot.events[0].expires = env.time + 500;
  env.reply = snapshot;
  assert.equal((await c.pull(item.id)).operation, 'upsert');
  env.time += 500;
  env.reply = page(snapshot.state, 1, 'delete');
  assert.equal((await c.pull(item.id)).operation, 'delete');
  assert.deepEqual(cursors(), [null, snapshot.cursor]);
  assert.deepEqual(invalidations, ['upsert', 'changed', 'delete']);
});

test('v1 cannot prove a shared approval snapshot across different items',async(t)=>{
 const {connect,item,seen}=rig(t);
 const api=connect();
 withheld(await api.resolver([item,{...item,id:randomUUID()}])(),'selection');
 assert.equal(seen.length,0);
});
