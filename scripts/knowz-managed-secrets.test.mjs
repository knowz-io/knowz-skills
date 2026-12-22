import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { createManagedTool } from '../knowz/skills/knowz-secrets/scripts/managed.mjs';

const tenantId = randomUUID(), userId = randomUUID(), id = randomUUID();
const reference = 'knowz-secret:v1:' + id;
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const item = { id, label: 'fixture', revision: 2, expiresAt };
const index = { tenantId, userId, canWrite: true, items: [item] };
const failure = /^Error: Managed operation unconfirmed\. Check privately before proceeding\.$/;

function fixture(overrides = {}) {
  const calls = [];
  const secrets = {
    async listManaged() { calls.push('list'); return index; },
    async prepareManaged(key) { calls.push('prepare'); return { key }; },
    async putManaged(key, body) { calls.push('put'); return { id: key, revision: body.revision }; },
    async useManaged() { calls.push('use'); return Uint8Array.of(42); },
    ...overrides,
  };
  const client = { baseUrl: 'https://fixture.invalid', dialect: 'platform', secrets };
  const crypto = {
    validManagedLabel: value => value === item.label,
    async sealManagedSecret(_, draft) { calls.push('seal'); return draft; },
    async openManagedSecret(_, row, use) { return use('public'); },
  };
  return { calls, client, crypto, tenantId, userId };
}

test('fixed empty-argument operation admits only one caller, including concurrent calls', async () => {
  const f = fixture();
  const bytes = Uint8Array.of(42);
  const tool = createManagedTool({ ...f, action: 'create', label: 'fixture', source: () => bytes });
  assert.equal(tool.name, 'create_managed_secret');
  for (const value of [null, [], 'x', { path: 'override' }, { value: 'override' }]) {
    await assert.rejects(tool.run(value), /unavailable/);
  }
  assert.deepEqual(f.calls, []);
  const first = tool.run({});
  await assert.rejects(tool.run({}), /unavailable/);
  const receipt = await first;
  assert.match(receipt.reference, /^knowz-secret:v1:[a-f0-9-]{36}$/);
  assert.deepEqual(receipt, { reference: receipt.reference, revision: 1 });
  assert.deepEqual(f.calls, ['list', 'prepare', 'seal', 'put']);
  assert.equal(bytes[0], 0);
});

test('unused authorizations expire after five minutes without contacting the API', async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const f = fixture();
  const tool = createManagedTool({ ...f, action: 'deliver', reference, revision: 2, consume: () => {} });
  now = 300_000;
  await assert.rejects(tool.run({}), /unavailable/);
  assert.deepEqual(f.calls, []);
});

test('no source or delivery access for wrong owner, tenant, revision or unusable records', async () => {
  for (const change of [
    { userId: randomUUID() }, { tenantId: randomUUID() }, { items: [] }, { items: [item, item] },
    ...[{ id: randomUUID() }, { revision: 3 }, { expiresAt: 1 }, { label: null }]
      .map(bad => ({ items: [{ ...item, ...bad }] })),
  ]) {
    for (const action of ['deliver', 'rotate']) {
      const f = fixture({ listManaged: async () => ({ ...index, ...change }) });
      const access = () => f.calls.push('private');
      const op = createManagedTool({ ...f, action, reference, revision: 2,
        ...(action === 'deliver' ? { consume: access } : { source: access }) });
      await assert.rejects(op.run({}), failure);
      assert.deepEqual(f.calls, []);
    }
  }
});

test('viewer cannot write and a failed or unconfirmed write is spent', async () => {
  for (const overrides of [
    { listManaged: async () => ({ ...index, canWrite: false }) },
    { prepareManaged: async () => { throw Error('private context'); } },
    { putManaged: async () => { throw Error('private context'); } },
    { putManaged: async () => ({ id: randomUUID(), revision: 3 }) },
    { putManaged: async () => ({ id, revision: 2 }) },
  ]) {
    const f = fixture(overrides);
    const bytes = Uint8Array.of(42);
    const tool = createManagedTool({ ...f, action: 'rotate', reference, revision: 2, source: () => bytes });
    await assert.rejects(tool.run({}), failure);
    await assert.rejects(tool.run({}), /unavailable/);
    assert.equal(bytes[0], overrides.listManaged ? 42 : 0);
  }
});

test('consumer output and errors stay private, delivered buffer is cleared', async () => {
  for (const fail of [true, false]) {
    let delivered;
    const op = createManagedTool({ ...fixture(), action: 'deliver', reference, revision: 2,
      async consume(bytes) {
        delivered = bytes;
        if (fail) throw Error('private app output');
        return bytes;
      } });
    if (fail) await assert.rejects(op.run({}), failure);
    else assert.deepEqual(await op.run({}), { delivered: true });
    assert.equal(delivered[0], 0);
    await assert.rejects(op.run({}), /unavailable/);
  }
});

test('reject invalid configuration and unbounded input', async () => {
  const f = fixture();
  const config = { ...f, action: 'rotate', reference, revision: 2, source: () => Uint8Array.of(1) };
  for (const bad of [{ reference: id }, { revision: 0 }, { action: 'delete' }, { label: 'override' },
    { expiresAt: null }, { client: { ...f.client, baseUrl: 'http://fixture.invalid' } }]) {
    assert.throws(() => createManagedTool({ ...config, ...bad }), /Invalid managed/);
  }
  for (const bytes of [new Uint8Array(), new Uint8Array(16385).fill(42)]) {
    await assert.rejects(createManagedTool({ ...config, source: () => bytes }).run({}), failure);
    assert.ok(bytes.every(x => !x));
  }
  assert.deepEqual(f.calls, ['list', 'list']);
});

// Set KNOWZ_TEST_SDK_ROOT to a trusted CLI installation (parent of node_modules).
// No credentials, config, sockets or network requests. Mock only the API transport.
const root = process.env.KNOWZ_TEST_SDK_ROOT;
test('official SDK v2 encrypted create, rotate and read with disposable keys', {
  skip: !root && 'Set KNOWZ_TEST_SDK_ROOT for the optional SDK interoperability check',
}, async () => {
  const sdk = name => import(pathToFileURL(join(root, 'node_modules', '@knowzai', name, 'dist/index.js')));
  const crypto = await sdk('crypto');
  const { createApiClient } = await sdk('api-client');
  const { privateKey } = generateKeyPairSync('x25519');
  const { d, x } = privateKey.export({ format: 'jwk' });
  const privateBytes = Buffer.from(d, 'base64url');
  const label = 'test fixture label';
  let record, value, wrongRevision = false;
  const traffic = [];
  const aad = (key, rev, field) => Buffer.from(
    `knowz-msg-v2|${tenantId}|managed-secret-v1|${userId}|${key}|${rev}|${expiresAt}|${field}|2`);
  const baseUrl = 'https://fixture.invalid';
  const api = baseUrl + '/api/v1/secrets/managed';
  const client = createApiClient({ baseUrl, retries: 0, fetchImpl: async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.get('cache-control'), 'no-store');
    traffic.push(init.body ?? '');
    if (String(url) === api && init.method === 'GET')
      return Response.json({ ...index, items: record ? [record] : [] });
    const [, key, op] = String(url).slice(api.length).split('/');
    assert.equal(String(url), api + '/' + key + (op ? '/' + op : ''));
    if (op === 'prepare' && init.method === 'POST')
      return Response.json({ publicKey: Buffer.from(x, 'base64url').toString('base64'), ticket: 'fixture' });
    const body = JSON.parse(init.body);
    if (init.method === 'PUT') {
      assert.equal(body.ticket, 'fixture');
      assert.equal(body.expiresAt, expiresAt);
      assert.equal(body.revision, (record?.revision ?? 0) + 1);
      const open = field => crypto.decryptEnvelopeToBytes(privateBytes,
        { ...body[field], encryptedDek: body[field].wrappedDek }, aad(key, body.revision, field));
      record = { id: key, revision: body.revision, expiresAt, label: new TextDecoder().decode(await open('label')) };
      value = await open('value');
      return Response.json({ id: key, revision: body.revision });
    }
    assert.equal(init.method, 'POST');
    assert.equal(op, 'use');
    assert.equal(body.revision, record.revision);
    const { encryptedDek, ...envelope } = await crypto.encryptEnvelope(Buffer.from(body.publicKey, 'base64'),
      value, aad(key, wrongRevision ? 1 : record.revision, 'delivery'));
    return Response.json({ ...envelope, wrappedDek: encryptedDek, version: 2 });
  } });
  const context = { client, crypto, tenantId, userId };
  const first = 'disposable original value', next = 'disposable replacement value';
  const saved = await createManagedTool({ ...context, action: 'create', label, expiresAt,
    source: () => Buffer.from(first) }).run({});
  assert.equal(record.label, label);
  assert.equal(Buffer.from(value).toString(), first);
  const rotated = await createManagedTool({ ...context, action: 'rotate', ...saved,
    source: () => Buffer.from(next) }).run({});
  assert.deepEqual(rotated, { reference: saved.reference, revision: 2 });
  let seen;
  const deliver = () => createManagedTool({ ...context, action: 'deliver', ...rotated,
    consume(bytes) { seen = Buffer.from(bytes).toString(); } }).run({});
  assert.deepEqual(await deliver(), { delivered: true });
  assert.equal(seen, next);
  wrongRevision = true;
  seen = undefined;
  await assert.rejects(deliver(), failure);
  assert.equal(seen, undefined);
  for (const text of [first, next, label]) {
    assert.ok(!traffic.join('').includes(text));
    assert.ok(!traffic.join('').includes(Buffer.from(text).toString('base64')));
  }
});
