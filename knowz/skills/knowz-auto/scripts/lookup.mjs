// A single read-only coding lookup. Keep the Codex plugin copy identical.
import { spawn } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const guid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const profilePattern = /^[\w][\w.-]{0,127}$/;
const budgetMs = 1500;
const maxBytes = 256 * 1024;

function options() {
  const { values, positionals } = parseArgs({
    options: { stream: { type: 'boolean' }, vault: { type: 'string' }, profile: { type: 'string' }, mode: { type: 'string', default: 'local' } },
    allowPositionals: true,
  });
  const query = positionals[0]?.trim();
  if (!guid.test(values.vault) || !['local', 'live', 'hybrid'].includes(values.mode)
      || (values.profile !== undefined && !profilePattern.test(values.profile))
      || positionals.length !== 1 || !query || query.length > 240 || /[\x00-\x1f]/.test(query)) {
    throw new Error('Invalid lookup');
  }
  return { ...values, query };
}

// The CLI's v8 SQLite store already contains FTS5. Query it read-only to avoid
// starting another runtime or loading the embedding and graph modules.
// Unknown layouts and older Node versions keep using the CLI.
function termsFor(query) {
  const terms = [];
  const anchors = [];
  for (const [raw] of query.matchAll(/"[^"]+"|[\p{L}\p{N}_]+/gu)) {
    if (!/[\p{L}\p{N}]/u.test(raw)) continue;
    const quoted = raw.startsWith('"');
    const symbol = /[a-z\d][A-Z]|[A-Z]{2}[a-z]|\w_\w/.test(raw);
    let term = quoted ? raw : '"' + raw + '"' + (symbol ? '' : '*');
    if (symbol && !quoted) {
      // Keep the full identifier required, allowing its spelling in prose,
      // snake_case, or camelCase without admitting arbitrary prefix matches.
      const words = raw.replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-z\d])([A-Z])/g, '$1 $2').split(/[ _]+/).filter(Boolean);
      if (words.length > 1) term = '("' + words.join('') + '" OR "' + words.join(' ') + '")';
    }
    terms.push(term);
    if (symbol || quoted) anchors.push(term);
    if (terms.length === 16) break;
  }
  // A missing identifier must not turn into hits for an incidental word.
  return [...new Set([terms.join(' AND '), anchors.length ? anchors.join(' AND ') : terms.join(' OR ')])].filter(Boolean);
}

export async function localIndex({ vault, profile, query }) {
  if (!guid.test(vault) || typeof query !== 'string' || !query.trim() || query.length > 240 || /[\x00-\x1f]/.test(query)) return;
  const root = process.env.KNOWZ_CONFIG_DIR ?? join(homedir(), '.knowz');
  let db;
  try {
    profile ??= process.env.KNOWZ_PROFILE ?? JSON.parse(readFileSync(join(root, 'config.json'), 'utf8')).activeProfile;
    if (typeof profile !== 'string' || !profilePattern.test(profile)) return;
    const file = join(root, 'local', profile + '.db');
    if (!lstatSync(file).isFile()) return;
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(file, { readOnly: true });
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=10; BEGIN');
    if (db.prepare("SELECT value FROM meta WHERE key='schemaVersion'").get()?.value !== '8') return;
    // Verify the item row too. An old FTS row may refer to an item that
    // has since moved out of the requested vault.
    const select = db.prepare(`SELECT i.id, i.vault_id AS vaultId, i.title, i.updated_at AS updatedAt,
        snippet(items_fts, 3, '', '', '…', 24) AS snippet
      FROM items_fts JOIN items i ON i.id=items_fts.item_id
      WHERE items_fts MATCH ? AND items_fts.vault_id=? COLLATE NOCASE AND i.vault_id=? COLLATE NOCASE
      ORDER BY bm25(items_fts, 0, 0, 5, 1, 3), i.id LIMIT 8`);
    for (const expression of termsFor(query)) {
      const rows = select.all(expression, vault, vault);
      if (rows.length) return scopedResults(rows, 'local', vault);
    }
    return { status: 'ok', hits: [] };
  } catch (error) {
    if (error.errcode === 5 || error.errcode === 6) return { status: 'busy', hits: [] };
    return undefined;
  } finally {
    db?.close();
  }
}

// The CLI can be a shell launcher. Stop its process group on POSIX so a
// timed-out lookup cannot keep running or hold the output pipe open.
function search(source, { vault, profile, query }, deadline) {
  const args = source === 'local'
    ? ['local', 'search', '--driver', 'sqlite', '--mode', 'fts']
    : ['search'];
  if (profile) args.push('--profile', profile);
  args.push('--vault', vault, '--limit', '8', '--json', '--', query);
  return new Promise((resolve) => {
    const group = process.platform !== 'win32';
    const child = spawn('knowz', args, { detached: group, stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks = [];
    let bytes = 0;
    const timer = setTimeout(() => stop('timeout'), Math.max(1, deadline - performance.now()));
    function stop(status) {
      clearTimeout(timer);
      child.stdout.destroy();
      if (child.pid) {
        try {
          if (group) process.kill(-child.pid, 'SIGKILL');
          else child.kill('SIGKILL');
        } catch { /* already exited */ }
      }
      resolve({ status, hits: [] });
    }
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) return stop('oversize');
      chunks.push(chunk);
    });
    child.stdout.on('error', () => stop('failed'));
    child.on('error', () => stop('unavailable'));
    child.on('close', code => {
      clearTimeout(timer);
      if (code !== 0) return resolve({ status: code === 3 ? 'auth' : 'failed', hits: [] });
      try {
        resolve(scopedResults(JSON.parse(Buffer.concat(chunks).toString()), source, vault));
      } catch {
        resolve({ status: 'invalid', hits: [] });
      }
    });
  });
}

function compact(text, limit) {
  return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, limit) : '';
}

function scopedResults(rows, source, vault) {
  if (!Array.isArray(rows)) throw new Error('Expected an array');
  const hits = [];
  let status = 'ok';
  for (const row of rows) {
    const id = source === 'local' ? row?.id : row?.knowledgeId;
    if (typeof row?.vaultId !== 'string' || row.vaultId.toLowerCase() !== vault.toLowerCase()
        || typeof id !== 'string' || !id.trim() || id.length > 128 || !compact(row.title, 120)) {
      status = 'filtered';
      continue;
    }
    const hit = { id, title: compact(row.title, 120), snippet: compact(row.snippet, 240) };
    if (source === 'local' && row.updatedAt) hit.updatedAt = compact(row.updatedAt, 32);
    hits.push(hit);
  }
  return { status, hits };
}

// Reciprocal rank fusion. Scores from FTS and the live API have different
// scales. Count each source once per item and keep the live text on overlap.
function merge(results) {
  const items = new Map();
  for (const [source, { hits }] of Object.entries(results)) {
    for (const [index, hit] of hits.entries()) {
      const key = guid.test(hit.id) ? hit.id.toLowerCase() : hit.id;
      const item = items.get(key) ?? { hit, sources: [], score: 0 };
      if (item.sources.includes(source)) continue;
      item.sources.push(source);
      item.score += 1 / (60 + index + 1);
      items.set(key, item);
    }
  }
  return [...items.values()].sort((a, b) => b.score - a.score).slice(0, 4)
    .map(({ hit, sources }) => ({ ...hit, sources }));
}

async function lookup(opts) {
  const sources = opts.mode === 'hybrid' ? ['live', 'local'] : [opts.mode];
  const deadline = performance.now() + budgetMs;
  // Insertion order breaks rank ties in favor of live results, regardless
  // of which source finishes first. Streaming consumers replace the preview.
  const results = Object.fromEntries(sources.map(source => [source, null]));
  await Promise.all(sources.map(async source => {
    const local = source === 'local' ? await localIndex(opts) : undefined;
    const result = local ?? await search(source, opts, deadline);
    results[source] = result;
    if (opts.stream && source === 'local' && result.hits.length && results.live === null) {
      console.log(JSON.stringify({ vaultId: opts.vault, status: { live: 'pending', local: result.status },
        hits: merge({ local: result }), final: false }));
    }
  }));
  const status = Object.fromEntries(sources.map(source => [source, results[source].status]));
  const hits = merge(results);
  console.log(JSON.stringify({ vaultId: opts.vault, status, hits, ...(opts.stream && { final: true }) }));
  if (!hits.length && sources.some(source => status[source] !== 'ok')) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let opts;
  try {
    opts = options();
  } catch {
    console.error('Usage: node lookup.mjs --vault <guid> [--profile <name>] [--mode local|live|hybrid] [--stream] -- "short query"');
    process.exitCode = 2;
  }
  if (opts) await lookup(opts);
}
