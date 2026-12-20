// An opt-in delivery boundary. No persistent answers. One host instance per
// trusted project, principal, session and route. Never accept host from a model.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { rank } from './intelligence.mjs';

const refused = (reason) => ({ status: 'withheld', reason, retry: false });
const digest = (s) => createHash('sha256').update(s).digest('hex');
const validId = (s) => typeof s === 'string' && s.length <= 256 && s.trim().length > 0;
const exceeds = (text, budget) => Buffer.byteLength(text) > budget;
const reasons = new Set([
  'off',
  'scope',
  'changed',
  'expired',
  'unsynced',
  'missing-store',
  'missing-profile',
  'denied',
  'busy',
  'budget',
  'inactive',
  'timeout',
  'selection',
  'policy',
  'topic',
  'invalid',
  'unavailable',
]);
const safe = (code) => (reasons.has(code) ? code : 'unavailable');

if (!isMainThread && workerData?.kind === 'knowz-reviewed-reader') {
  const { decisionLookup } = await import('./guidance.mjs');
  parentPort.on('message', async ({ topic }) => {
    try {
      const result = await decisionLookup(workerData.binding);
      if (result.status !== 'ok') return parentPort.postMessage(refused(safe(result.status)));
      if (
        result.vaultId !== workerData.binding.vault ||
        result.verifiedLive !== false ||
        !result.hits.length ||
        result.hits.length > 4
      )
        throw Error();
      const rows = result.hits.map(({ id, title, content }) => ({ id, title, content }));
      // A topic can suppress unrelated advisory bundles. It cannot select a
      // subset of a reviewed bundle or grant any additional access.
      if (topic !== undefined && rank(topic, rows).length === 0)
        return parentPort.postMessage(refused('topic'));
      const payload = JSON.stringify(rows.map(({ title, content }) => ({ title, content })));
      parentPort.postMessage({ status: 'ok', payload });
    } catch {
      parentPort.postMessage(refused('invalid'));
    }
  });
}

function makeReader(profile, vault) {
  let worker, pending;
  function stop() {
    const current = worker;
    worker = undefined;
    pending?.(refused('unavailable'));
    pending = undefined;
    current?.terminate();
  }
  async function read(topic, signal) {
    if (!worker) {
      const current = new Worker(new URL(import.meta.url), {
        execArgv: [],
        workerData: { kind: 'knowz-reviewed-reader', binding: { mode: 'reviewed', profile, vault } },
        env: Object.fromEntries(
          ['HOME', 'USERPROFILE', 'KNOWZ_CONFIG_DIR']
            .filter((k) => process.env[k] !== undefined)
            .map((k) => [k, process.env[k]]),
        ),
      });
      worker = current;
      current.on('error', () => {
        if (current === worker) stop();
      });
      current.on('exit', () => {
        if (current === worker) stop();
      });
      current.on('message', (result) => {
        if (current !== worker) return;
        const fn = pending;
        pending = undefined;
        current.unref();
        fn?.(result);
      });
    }
    if (signal.aborted) return refused('unavailable');
    signal.addEventListener('abort', stop, { once: true });
    try {
      return await new Promise((resolve) => {
        pending = resolve;
        worker.ref();
        worker.postMessage({ topic });
      });
    } finally {
      signal.removeEventListener('abort', stop);
    }
  }
  return { read, stop };
}

// A managed host owns authorizations, expiry, selection and live verification.
// resolve must implement resolveDecisions(host) and enforce its own cancellation.
// Never promote locally reviewed evidence into a managed decision.
export function openDelivery({
  mode,
  profile,
  vault,
  resolve,
  budget = 1200,
  deadlineMs = mode === 'reviewed' ? 350 : 1500,
} = {}) {
  const local = mode === 'reviewed';
  if (
    !Number.isSafeInteger(budget) ||
    budget < 1 ||
    budget > 1200 ||
    !Number.isSafeInteger(deadlineMs) ||
    deadlineMs < 1 ||
    deadlineMs > (local ? 350 : 1500) ||
    !(local
      ? typeof profile === 'string' &&
        /^[\w][\w.-]{0,127}$/.test(profile) &&
        typeof vault === 'string' &&
        /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(vault) &&
        !resolve
      : mode === 'managed' && typeof resolve === 'function' && profile === undefined && vault === undefined)
  )
    throw Error('Invalid trusted binding');
  const cwd = process.cwd(),
    reader = local ? makeReader(profile, vault) : null;
  let active,
    closed = false;
  const previous = new Map();
  function cancel(reason) {
    if (!active) return;
    active.release(refused(reason));
    active.controller.abort();
    active = undefined;
  }
  async function request({ task, topic, signal } = {}) {
    if (closed || signal?.aborted) return refused('cancelled');
    if (
      !validId(task) ||
      process.cwd() !== cwd ||
      (topic !== undefined && (!local || typeof topic !== 'string' || topic.length > 240))
    )
      return refused('scope');
    if (active?.task === task) return refused('pending');
    cancel('superseded');
    const cutoff = performance.now() + deadlineMs;
    const controller = new AbortController();
    const state = { task, controller };
    const interruption = new Promise((resolve) => {
      state.release = resolve;
    });
    active = state;
    const abort = () => {
      if (active === state) cancel('cancelled');
    };
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => {
      if (active === state) cancel('timeout');
    }, deadlineMs);
    try {
      const result = await Promise.race([
        interruption,
        local
          ? reader.read(topic, controller.signal)
          : resolve({ signal: controller.signal, deadlineMs, budget }),
      ]);
      if (result?.status === 'withheld' && controller.signal.aborted)
        return refused(
          ['cancelled', 'timeout', 'superseded'].includes(result.reason) ? result.reason : 'cancelled',
        );
      if (state !== active || signal?.aborted || process.cwd() !== cwd) return refused('cancelled');
      if (performance.now() >= cutoff) return refused('timeout');
      if (result?.status !== 'ok') return refused(safe(result?.reason));
      if (typeof result.payload !== 'string' || !result.payload.length || exceeds(result.payload, budget))
        return refused('budget');
      const payload = result.payload;
      const units = JSON.parse(payload);
      if (JSON.stringify(units) !== payload) return refused('invalid');
      if (!Array.isArray(units) || !units.length || units.length > 4) return refused('invalid');
      if (!local) {
        if (
          result.complete !== true ||
          result.evidenceType !== 'managed-decision' ||
          result.kind !== 'decision' ||
          !Array.isArray(result.evidence) ||
          result.evidence.length !== units.length
        )
          return refused('invalid');
        const ids = new Set();
        for (const [i, e] of result.evidence.entries()) {
          if (
            typeof e.content !== 'string' ||
            e.content.length > 16384 ||
            !validId(e.sourceId) ||
            ids.has(e.sourceId) ||
            !Number.isSafeInteger(e.revision) ||
            e.revision < 1
          )
            return refused('invalid');
          ids.add(e.sourceId);
          const item = JSON.parse(e.content);
          if (
            e.sync !== 'live' ||
            !Number.isSafeInteger(e.expires) ||
            e.expires <= Date.now() ||
            (e.authorizedUntil !== undefined &&
              (!Number.isSafeInteger(e.authorizedUntil) ||
                e.authorizedUntil > e.expires ||
                e.authorizedUntil <= Date.now())) ||
            e.digest !== digest(e.content) ||
            JSON.stringify(item) !== e.content ||
            item.expires !== e.expires ||
            item.id !== e.sourceId ||
            item.revision !== e.revision ||
            item.state !== 'approved' ||
            typeof item.rule !== 'string' ||
            !item.rule.trim() ||
            !Array.isArray(item.exceptions) ||
            !item.exceptions.length ||
            !item.exceptions.every((x) => typeof x === 'string' && x.trim()) ||
            JSON.stringify({ rule: item.rule, exceptions: item.exceptions }) !== JSON.stringify(units[i])
          )
            return refused('invalid');
        }
      }
      const key = digest(
        JSON.stringify([task, payload, local ? null : result.evidence.map((e) => e.digest)]),
      );
      if (performance.now() >= cutoff) return refused('timeout');
      if (!local && result.evidence.some((e) => (e.authorizedUntil ?? e.expires) <= Date.now()))
        return refused('inactive');
      const taskKey = digest(task);
      const duplicate = previous.get(taskKey) === key;
      previous.delete(taskKey);
      previous.set(taskKey, key);
      if (previous.size > 128) previous.delete(previous.keys().next().value);
      if (duplicate) return { status: 'duplicate', retry: false };
      return {
        status: 'ok',
        route: mode,
        verifiedLive: !local,
        complete: true,
        payload,
        tokenUpperBound: Buffer.byteLength(payload),
      };
    } catch {
      return refused('unavailable');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (active === state) active = undefined;
    }
  }
  return {
    request,
    close() {
      closed = true;
      cancel('cancelled');
      reader?.stop();
      previous.clear();
    },
  };
}

if (isMainThread && process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let client;
  try {
    const {
      values: { profile, vault, topic },
    } = parseArgs({
      options: { profile: { type: 'string' }, vault: { type: 'string' }, topic: { type: 'string' } },
    });
    client = openDelivery({ mode: 'reviewed', profile, vault });
    const result = await client.request({ task: 'one', topic });
    console.log(JSON.stringify(result));
    if (result.status !== 'ok') process.exitCode = 1;
  } catch {
    console.log(JSON.stringify(refused('invalid')));
    process.exitCode = 1;
  } finally {
    client?.close();
  }
}
