// Opt-in trusted host adapter for enterprise/v1. Never accept a URL, a worker
// identity, credentials, or a set of mandatory decisions from model input.
import { createHash } from 'node:crypto';
import { checkpoint } from './managed-checkpoint.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
const uuid = (id) =>
  typeof id === 'string' &&
  /^(?!00000000-0000-0000-0000-000000000000$)[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const hex = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const text = (s) =>
  typeof s === 'string' && s.trim() && s.length <= 8192 && s.isWellFormed() && s.normalize('NFC') === s;
const list = (xs) => Array.isArray(xs) && xs.length > 0 && xs.length <= 32 && xs.every(text);
const refused = (reason) => ({ status: 'withheld', reason, retry: false });

class Failure extends Error {}
function check(ok, reason = 'invalid') {
  if (!ok) throw new Failure(reason);
}
function exact(value, keys) {
  const fields = keys.split(' ');
  check(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === fields.length &&
      fields.every((k) => Object.hasOwn(value, k)),
  );
}
function fresh(expires, time) {
  check(positive(expires) && expires > time, 'expired');
}

async function read(response) {
  if (response.status !== 200 || response.redirected) {
    response.body?.cancel().catch(() => {});
    throw new Failure(
      response.status === 409
        ? 'unsynced'
        : [401, 403, 404].includes(response.status)
          ? 'denied'
          : 'unavailable',
    );
  }
  const limit = 100000; // 16 KB canonical content plus JSON escaping in the HTTP envelope.
  check(
    /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')) &&
      Number(response.headers.get('content-length')) <= limit,
  );
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    check(length <= limit);
    chunks.push(chunk);
  }
  const json = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  const result = JSON.parse(json);
  // JSON.parse keeps only the last value for duplicate names. Scan the
  // already validated JSON for duplicate keys, including escaped spellings.
  const objects = [];
  for (const [token] of json.matchAll(/"(?:\\.|[^"\\])*"\s*:?|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      const keys = objects.at(-1);
      check(!keys.has(key));
      keys.add(key);
    }
  }
  return result;
}

function validateAccess(identity, expected, mode, now) {
  exact(
    identity,
    'version bindingId client tenantId repositoryId vaultId scopeEpoch canReadDecision canShareDecision canSyncMetadata expires',
  );
  check(identity.version === 1 && hex(identity.scopeEpoch));
  check(
    Object.entries(expected).every(([key, value]) => identity[key] === value),
    'scope',
  );
  check(
    typeof identity.canShareDecision === 'boolean' &&
      typeof identity.canSyncMetadata === 'boolean' &&
      identity.canReadDecision === true &&
      (mode === 'sync' ? identity.canSyncMetadata : identity.canShareDecision),
    'denied',
  );
  fresh(identity.expires, now);
  return identity;
}

function validateDecision(wrapper, { id, owner }, scope, now) {
  exact(wrapper, 'content digest expires');
  const { content, digest } = wrapper;
  check(typeof content === 'string' && Buffer.byteLength(content) <= 16000 && sha(content) === digest);
  const d = JSON.parse(content);
  const keys =
    'authority checks exceptions expires id owner project revision rule schema sensitivity source starts state supersedes tenant uses vault';
  exact(d, keys);
  check(JSON.stringify(Object.fromEntries(keys.split(' ').map((key) => [key, d[key]]))) === content);
  check(
    d.tenant === scope.tenantId &&
      d.project === scope.repositoryId &&
      d.vault === scope.vaultId &&
      d.owner === owner &&
      d.id === id,
    'scope',
  );
  check(
    d.authority === 'mandatory' &&
      d.schema === 'knowz.decision.v1' &&
      d.state === 'approved' &&
      d.sensitivity === 'normal' &&
      Array.isArray(d.uses) &&
      d.uses.length === 1 &&
      d.uses[0] === 'agent-context',
  );
  check(
    positive(d.revision) &&
      d.supersedes === (d.revision === 1 ? null : d.revision - 1) &&
      typeof d.source === 'string' &&
      d.source.startsWith(id + '@') &&
      d.source.length <= 64 &&
      /^[1-9][0-9]*$/.test(d.source.slice(37)),
  );
  check(text(d.rule) && list(d.checks) && list(d.exceptions));
  check(
    positive(d.expires) && wrapper.expires <= d.expires && positive(d.starts) && d.starts <= now,
    'inactive',
  );
  fresh(wrapper.expires, now);
  return d;
}

function floor(old, revision, state, deleted, expiry) {
  if (!old) return;
  check(
    revision > old.revision ||
      (revision === old.revision &&
        (deleted || (!old.deleted && old.state === state && old.expiry === expiry))),
    'unsynced',
  );
}

function validatePage(page, id, input, now) {
  exact(page, 'version scopeEpoch previous state events cursor expires');
  const old = input.old;
  const previous = old?.cursor ? old.state : null;
  check(page.version === 1 && page.scopeEpoch === input.epoch && page.previous === previous, 'unsynced');
  fresh(page.expires, now);
  check(
    page.expires <= now + 300000 &&
      typeof page.cursor === 'string' &&
      /^[a-zA-Z0-9_-]{32,4096}$/.test(page.cursor),
  );
  check(hex(page.state) && Array.isArray(page.events) && page.events.length <= 1);
  if (previous) fresh(old.deadline, now);
  if (!page.events.length) {
    check(previous === page.state, 'unsynced');
    if (!old.deleted) fresh(old.expiry, now);
    return { ...old, operation: 'unchanged' };
  }
  const event = page.events[0];
  exact(event, 'eventId itemId revision operation digest expires');
  const { operation, revision, digest, expires: expiry } = event;
  const deleted = operation === 'delete';
  check(event.itemId === id && positive(revision));
  if (deleted) check(previous && digest === null && expiry === null);
  else {
    check(operation === 'upsert' && hex(digest));
    fresh(expiry, now);
  }
  check(
    page.state === sha([id, revision, digest ?? 'deleted'].join('|')) &&
      event.eventId === sha(operation + '|' + page.state),
  );
  floor(old, revision, page.state, deleted, expiry);
  return { operation: previous === page.state ? 'unchanged' : operation, revision, deleted, expiry };
}

export function openManaged({
  origin,
  bindingId,
  client,
  tenantId,
  repositoryId,
  vaultId,
  credential,
  directory,
  invalidate,
  fetch: request = globalThis.fetch,
  now = Date.now,
}) {
  const expected = { bindingId, client, tenantId, repositoryId, vaultId };
  check(
    typeof origin === 'string' &&
      origin.startsWith('https://') &&
      new URL(origin).origin === origin &&
      [bindingId, tenantId, repositoryId, vaultId].every(uuid) &&
      typeof client === 'string' &&
      /^[a-z0-9][a-z0-9_-]{0,63}$/.test(client) &&
      [credential, invalidate, request, now].every((x) => typeof x === 'function'),
    'scope',
  );
  const db = directory === undefined ? null : checkpoint(directory, sha(JSON.stringify([origin, expected])));
  const revisions = new Map();
  let active,
    closed = false,
    epoch,
    observed = 0;
  function clock() {
    const time = now();
    check(positive(time) && time >= observed, 'expired');
    return (observed = time);
  }
  // The trusted host must finish quarantine and invalidate derived context
  // synchronously. If that fails this instance may not be reused.
  function purge(reason) {
    try {
      const result = invalidate(reason);
      if (result?.then) {
        Promise.resolve(result).catch(() => {});
        throw new Failure('unavailable');
      }
    } catch {
      closed = true;
      throw new Failure('unavailable');
    }
  }

  async function run(mode, params, { signal, deadlineMs = 1500, budget = 1200 } = {}) {
    if (closed || active) return refused(closed ? 'inactive' : 'busy');
    const controller = new AbortController();
    active = controller;
    const stop = () => controller.abort();
    signal?.addEventListener('abort', stop, { once: true });
    let timer;
    let committing = false;
    try {
      check(positive(deadlineMs) && deadlineMs <= 1500 && positive(budget) && budget <= 1200, 'budget');
      const cutoff = performance.now() + deadlineMs;
      const timedOut = new Promise((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(new Failure('timeout')), { once: true });
        timer = setTimeout(stop, deadlineMs);
      });
      // Validation may fail synchronously before the first race is installed.
      timedOut.catch(() => {});
      function guard() {
        check(
          !signal?.aborted && !controller.signal.aborted && !closed && performance.now() < cutoff,
          'timeout',
        );
        return clock();
      }
      guard();
      // v1 verifies grants but has no atomic snapshot of multiple item
      // heads. An earlier item could be withdrawn while reading another.
      if (mode === 'share') check(params.length === 1, 'selection');
      const start = db?.current();
      if (start) check(observed >= start.observed, 'expired');
      const token = await Promise.race([credential(), timedOut]);
      check(typeof token === 'string' && /^[!-~]{1,8192}$/.test(token), 'denied');
      async function call(path, body) {
        guard();
        const response = await request(origin + '/api/v1/agent-access/repository/' + path, {
          headers: {
            Authorization: 'KnowzAgent ' + token,
            'X-Knowz-Agent': client,
            'X-Knowz-Binding': bindingId,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          method: body ? 'POST' : 'GET',
          body: body ? JSON.stringify(body) : undefined,
          signal: controller.signal,
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
        });
        guard();
        return read(response);
      }
      const send = (path, body) => Promise.race([call(path, body), timedOut]);
      const grant = async () => validateAccess(await send('capabilities'), expected, mode, guard());
      const before = await grant();
      const preview = await send('preview');
      exact(preview, 'available');
      check(preview.available === true, 'denied');
      guard();
      const changed =
        (epoch && epoch !== before.scopeEpoch) || (start?.epoch && start.epoch !== before.scopeEpoch);
      if (changed) purge('changed');
      epoch = before.scopeEpoch;

      async function verify() {
        const after = await grant();
        check(after.scopeEpoch === before.scopeEpoch && after.expires === before.expires, 'scope');
        return guard();
      }
      if (mode === 'sync') {
        check(db && uuid(params), 'scope');
        const key = sha(params);
        const input = db.begin(start.generation, epoch, key, guard(), check);
        if (input.reset && !changed) purge('changed');
        const page = await send('changes/' + params, { version: 1, cursor: input.old?.cursor ?? null });
        const time = await verify();
        const value = validatePage(page, params, input, time);
        floor(revisions.get(key), value.revision, page.state, value.deleted, value.expiry);
        if (value.operation !== 'unchanged') purge(value.operation);
        const commitTime = guard();
        fresh(page.expires, commitTime);
        fresh(before.expires, commitTime);
        if (!value.deleted) fresh(value.expiry, commitTime);
        committing = true;
        db.apply(input, key, page, value, commitTime, check);
        committing = false;
        revisions.set(key, {
          revision: value.revision,
          deleted: value.deleted,
          expiry: value.expiry,
          state: page.state,
        });
        return { status: 'ok', operation: value.operation, revision: value.revision };
      }

      const evidence = [],
        units = [],
        floors = [];
      for (const ref of params) {
        const wrapper = await send('decisions/' + ref.id);
        const d = validateDecision(wrapper, ref, expected, guard());
        const key = sha(d.id),
          state = sha([d.id, d.revision, wrapper.digest].join('|'));
        for (const old of [db?.position(key), revisions.get(key)])
          floor(old, d.revision, state, false, d.expires);
        floors.push([key, { revision: d.revision, state, deleted: false, expiry: d.expires }]);
        units.push({ rule: d.rule, exceptions: d.exceptions });
        evidence.push({
          ...wrapper,
          expires: d.expires,
          authorizedUntil: Math.min(wrapper.expires, before.expires),
          sourceId: d.id,
          source: d.source,
          authority: d.authority,
          revision: d.revision,
          sync: 'live',
        });
      }
      const payload = JSON.stringify(units);
      check(Buffer.byteLength(payload) <= budget, 'budget');
      const time = await verify();
      check(db?.current().generation === start?.generation, 'changed');
      for (const e of evidence) fresh(e.authorizedUntil, time);
      for (const [key, value] of floors) revisions.set(key, value);
      return {
        status: 'ok',
        kind: 'decision',
        evidenceType: 'managed-decision',
        complete: true,
        evidence,
        payload,
      };
    } catch (error) {
      controller.abort();
      const reason = error instanceof Failure ? error.message : 'unavailable';
      // A competing writer already moved the checkpoint, or a failed SQLite
      // transaction rolled back. Do not destroy the last committed cursor.
      try {
        if (!committing && reason !== 'changed') db?.invalidate(observed);
      } catch {
        closed = true;
      }
      try {
        purge(reason);
      } catch {
        return refused('unavailable');
      }
      return refused(reason);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      active = undefined;
      if (closed) db?.close();
    }
  }

  return {
    pull: (id, options) => run('sync', id, options),
    resolver(refs) {
      check(
        Array.isArray(refs) &&
          refs.length > 0 &&
          refs.length <= 4 &&
          refs.every((r) => uuid(r?.id) && uuid(r?.owner)) &&
          new Set(refs.map((r) => r.id)).size === refs.length,
        'selection',
      );
      const fixed = refs.map(({ id, owner }) => ({ id, owner }));
      return (options) => run('share', fixed, options);
    },
    close() {
      if (closed) return;
      closed = true;
      if (active) active.abort();
      else db?.close();
    },
  };
}
