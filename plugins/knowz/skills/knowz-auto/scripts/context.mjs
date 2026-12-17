// Optional integration for a long-lived local harness. The host supplies its
// already connected repository client. No server registration or network I/O.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { isAbsolute } from 'node:path';

if (!isMainThread && workerData?.kind === 'knowz-decision-reader') {
  const { localIndex } = await import('./lookup.mjs');
  parentPort.on('message', async ({ id, query }) => {
    let result;
    try {
      result = await localIndex({
        vault: workerData.vault,
        profile: workerData.profile,
        project: workerData.project,
        approved: workerData.approved,
        query,
      });
    } catch {}
    parentPort.postMessage({
      id,
      status: result?.status ?? 'unavailable',
      notes: result?.hits.slice(0, 2) ?? [],
    });
  });
}

// Offset counts call edges. Several edges may share a single caller node.
// Interactive callers need only a few examples. Offline analysis can request
// more, with a hard ceiling and explicit partial results for oversized replies.
export async function readCallers(call, { file, symbol }, signal, maxEdges = 3) {
  if (!Number.isInteger(maxEdges) || maxEdges < 1 || maxEdges > 1024) throw Error('Invalid graph budget');
  const nodes = new Map();
  let offset = 0,
    limit = Math.min(8, maxEdges);
  while (offset < maxEdges) {
    signal?.throwIfAborted();
    const page = await call(
      'repo_graph',
      { file, symbol, relation: 'callers', limit: Math.min(limit, maxEdges - offset), offset },
      signal,
    );
    if (page?.code === 'result_too_large' && limit > 1) {
      limit = Math.floor(limit / 2);
      continue;
    }
    if (!Array.isArray(page?.nodes)) throw Error('Invalid caller response');
    for (const n of page.nodes) {
      if (typeof n?.id !== 'string' || !n.id || n.id.length > 2048) throw Error('Invalid caller');
      nodes.set(n.id, n);
    }
    if (!page.hasMore) return { nodes: [...nodes.values()], partial: !!page.truncated };
    if (!Array.isArray(page.edges) || !page.edges.length) break;
    offset += page.edges.length;
  }
  return { nodes: [...nodes.values()], partial: true };
}

export function openContext({
  vault,
  profile,
  project,
  approved,
  call,
  candidates,
  configDir = process.env.KNOWZ_CONFIG_DIR,
}) {
  if (
    typeof vault !== 'string' ||
    typeof call !== 'function' ||
    !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(vault) ||
    typeof profile !== 'string' ||
    !/^[\w][\w.-]{0,127}$/.test(profile)
  )
    throw Error('Invalid context scope');
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { kind: 'knowz-decision-reader', vault, profile, project, approved },
    env: configDir ? { KNOWZ_CONFIG_DIR: configDir } : {},
    execArgv: [],
  });
  let serial = 0,
    closed = false,
    active = false,
    graphBusy = false,
    available = true;
  const pending = new Map();
  worker.on('message', (msg) => {
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  function offline() {
    available = false;
    for (const resolve of pending.values()) resolve({ status: 'unavailable', notes: [] });
    pending.clear();
  }
  worker.on('error', offline);
  worker.on('exit', offline);
  return {
    async close() {
      closed = true;
      offline();
      await worker.terminate();
    },
    async get({ file, symbol, query = symbol, budgetMs = 150 }) {
      if (
        typeof file !== 'string' ||
        !file ||
        file.length > 512 ||
        isAbsolute(file) ||
        /[\\:\x00-\x1f]/.test(file) ||
        file.split('/').includes('..') ||
        typeof symbol !== 'string' ||
        !/^[\w$]{1,128}$/.test(symbol) ||
        typeof query !== 'string' ||
        !query.trim() ||
        query.length > 240 ||
        !Number.isInteger(budgetMs) ||
        budgetMs < 1 ||
        budgetMs > 3000
      )
        throw Error('Invalid context request');
      if (closed || active)
        return {
          status: { local: closed ? 'closed' : 'busy', graph: closed ? 'closed' : 'busy' },
          notes: [],
          callers: [],
        };
      active = true;
      const id = ++serial;
      const abort = new AbortController();
      const packet = { status: { local: 'timeout', graph: 'timeout' }, notes: [], callers: [] };
      let timer;
      const deadline = new Promise((resolve) => {
        timer = setTimeout(resolve, budgetMs);
      });
      const notes = available
        ? new Promise((resolve) => {
            pending.set(id, resolve);
            worker.postMessage({ id, query });
          }).then((result) => {
            packet.notes = result.notes;
            packet.status.local = result.status;
          })
        : Promise.resolve((packet.status.local = 'unavailable'));
      const graph = (async () => {
        if (graphBusy) {
          packet.status.graph = 'busy';
          return;
        }
        graphBusy = true;
        try {
          const { nodes, partial } = await readCallers(call, { file, symbol }, abort.signal);
          for (const node of nodes.slice(0, 3)) {
            if (abort.signal.aborted) return;
            const snippet = await call('get_code_snippet', { nodeId: node.id }, abort.signal);
            if (!snippet.text || typeof snippet.text !== 'string' || typeof node.id !== 'string')
              throw Error();
            if (!snippet.truncated && snippet.text.length <= 1200)
              packet.callers.push({ id: node.id, text: snippet.text });
          }
          packet.status.graph = !partial && nodes.length === packet.callers.length ? 'ok' : 'partial';
        } catch {
          packet.status.graph = 'unavailable';
          packet.callers = [];
        } finally {
          graphBusy = false;
        }
      })();
      // A slow source never withholds a ready source beyond the host budget.
      // A host that ignores cancellation cannot queue overlapping graph requests.
      const done = Promise.all([notes, graph]);
      try {
        await Promise.race([deadline, done]);
        // Candidates are scoped path hints only. The host must re-read and
        // verify them. Never claim that an import proves a live call.
        if (candidates) {
          const paths = candidates(file, symbol);
          packet.candidates = paths.slice(0, 8);
          packet.moreCandidates = paths.length > 8;
        }
        return structuredClone(packet);
      } finally {
        active = false;
        clearTimeout(timer);
        pending.get(id)?.({ status: 'timeout', notes: [] });
        pending.delete(id);
        abort.abort();
      }
    },
  };
}
