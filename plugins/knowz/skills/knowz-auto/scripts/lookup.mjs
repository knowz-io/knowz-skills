// A single read-only coding lookup. Keep the Codex plugin copy identical.
import { prepare } from './semantic.mjs';
import { parseQuery, literal, contains } from './intelligence.mjs';
import { runCli } from './cli-read.mjs';
import { localStore, readStore, storeStatus } from './store.mjs';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const guid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const profilePattern = /^[\w][\w.-]{0,127}$/;
const budgetMs = 1500;
// This hint can only skip a process or select explicit live mode for newer CLIs.
// The CLI alone resolves the checkout, verifies identity and authorizes agent use.
function hybridInstalled() {
  const directory = join(process.env.KNOWZ_CONFIG_DIR ?? join(homedir(), '.knowz'), 'hybrid-v1');
  if (!existsSync(directory)) return false;
  const start = realpathSync(process.cwd());
  let root = start;
  while (!existsSync(join(root,'.git'))) {
    if (dirname(root) === root) { root = start; break; }
    root = dirname(root);
  }
  const key = createHash('sha256').update(root).digest('hex');
  return existsSync(join(directory, key + '.json'));
}
// Scope already checked against the item and the FTS row. Keep current tags
// out of the response, including provisional streaming frames.
const localTags = new WeakMap();

export function projectQuery({ query, project, approved = false }) {
  if (typeof query !== 'string' || !query.trim() || /[\x00-\x1f]/.test(query)) return;
  if (project === undefined) return !approved && query.length <= 240 ? query : undefined;
  if (typeof project !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u.test(project)
      || project !== project.trim() || typeof approved !== 'boolean') return;
  const scoped = '"' + project + '" ' + (approved ? '"Approved" ' : '') + query;
  return scoped.length <= 240 ? scoped : undefined;
}

function options() {
  const { values, positionals } = parseArgs({
    options: {
      'cli-local': { type: 'boolean' }, evidence: { type: 'boolean' }, stream: { type: 'boolean' }, vault: { type: 'string' }, profile: { type: 'string' },
      mode: { type: 'string', default: 'local' }, project: { type: 'string' }, approved: { type: 'boolean' },
    },
    allowPositionals: true,
  });
  const {mode, profile, vault, project, approved, stream} = values;
  if (mode === 'project') {
    if (vault !== undefined || profile !== undefined || stream || values['cli-local'])
      throw Error('Unexpected project override');
  } else if (!guid.test(vault) || (profile !== undefined && !profilePattern.test(profile))) throw Error('Invalid scope');
  if (values['cli-local'] && (!['local','hybrid'].includes(mode) || project !== undefined || values.evidence)) throw Error('Invalid legacy read');
  if (mode === 'unified' && (!profile || stream)) throw Error('Invalid unified scope');
  if (mode === 'reviewed' || mode === 'checked') {
    if (!profile || positionals.length || project !== undefined || approved || stream || values.evidence) throw Error('Invalid decision read');
    return values;
  }
  const query = positionals[0]?.trim();
  if (!['local','live','hybrid','unified','project'].includes(mode) || positionals.length !== 1 ||
      (mode !== 'local' && (project !== undefined || approved)) || !projectQuery({...values,query})) throw Error('Invalid lookup');
  return { ...values, query };
}

// The CLI's v8 SQLite store already contains FTS5. Query it read-only to avoid
// starting another runtime or loading the embedding and graph modules.
// Unknown layouts are unavailable. Only explicit manual legacy reads may launch the CLI.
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

export async function localIndex({ vault, profile, query, project, approved }) {
  query = projectQuery({query, project, approved});
  if (!guid.test(vault) || typeof query !== 'string' || !query.trim() || query.length > 240 || /[\x00-\x1f]/.test(query)) return;
  try {
    return await readStore(localStore(profile), db => {
      // Verify the item row too. An old FTS row may refer to an item that
      // has since moved out of the requested vault.
      const tags = db.prepare('PRAGMA table_info(items)').all().some(c => c.name === 'tags')
        ? 'substr(i.tags, 1, 8192)' : 'NULL';
      const select = db.prepare(`SELECT i.id, i.vault_id AS vaultId, i.title, i.updated_at AS updatedAt, ${tags} AS tagData,
          snippet(items_fts, 3, '', '', '…', 24) AS snippet
        FROM items_fts JOIN items i ON i.id=items_fts.item_id
        WHERE items_fts MATCH ? AND items_fts.vault_id=? COLLATE NOCASE AND i.vault_id=? COLLATE NOCASE
        ORDER BY bm25(items_fts, 0, 0, 5, 1, 3), i.id LIMIT 8`);
      for (const expression of termsFor(query)) {
        const rows = select.all(expression, vault, vault);
        if (rows.length) return scopedResults(rows, 'local', vault);
      }
      return { status: 'ok', hits: [] };
    });
  } catch (error) {
    if (storeStatus(error) === 'busy') return { status: 'busy', hits: [] };
    return undefined;
  }
}

function search(source, { vault, profile, query }, deadline) {
  const args = source === 'local'
    ? ['local', 'search', '--driver', 'sqlite', '--mode', 'fts']
    : ['search'];
  if (source === 'live' && hybridInstalled()) args.push('--cloud');
  if (source === 'project') args.push('--agent', '--explain');
  if (source === 'unified') args.push('--unified', '--explain');
  if (profile) args.push('--profile', profile);
  if (vault) args.push('--vault', vault);
  args.push('--limit', '8', '--json', '--', query);
  return runCli(args, deadline, (rows, route, scope) => {
    if (source === 'project') {
      if (!route || !guid.test(scope)) throw Error('Missing project scope');
      return { ...scopedResults(rows, source, scope), route, vaultId: scope };
    }
    const result = scopedResults(rows, source, vault);
    if (source === 'unified' && route) result.route = route;
    return result;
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
    if (source === 'local' && typeof row.tagData === 'string') {
      try {
        const tags = JSON.parse(row.tagData);
        if (Array.isArray(tags)) localTags.set(hit, tags.filter(t => typeof t === 'string' && t.length <= 128).slice(0,32));
      } catch { /* incomplete tags supply no aliases */ }
    }
    hits.push(hit);
  }
  return { status, hits };
}

// Reciprocal rank fusion. Scores from FTS and the live API have different
// scales. Count each source once per item and keep the live text on overlap.
export function merge(results, opts) {
  const items = new Map();
  for (const [source, { hits }] of Object.entries(results)) {
    for (const [index, hit] of hits.slice(0, 8).entries()) {
      const key = guid.test(hit.id) ? hit.id.toLowerCase() : hit.id;
      const item = items.get(key) ?? { hit, sources: [], score: 0 };
      if (item.sources.includes(source)) continue;
      item.sources.push(source);
      item.score += 1 / (60 + index + 1);
      items.set(key, item);
    }
  }
  const fused = [...items.values()].sort((a, b) => b.score - a.score)
    .map(({ hit, sources }) => {
      const entry = { ...hit, sources };
      if (localTags.has(hit)) localTags.set(entry, localTags.get(hit));
      return entry;
    });
  if (!opts.evidence) return fused.slice(0, 4);
  const parsed = parseQuery(opts.query);
  if (!parsed) return [];
  // Rerank only the scoped excerpts already returned. Preserve semantic-only
  // leads on natural language queries, never on a missing literal or exclusion.
  const dotted = [...parsed.positive.matchAll(/[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)+/gu)].map(m => m[0]);
  const visible = fused.filter(hit =>
    dotted.every(tag => [hit.title, hit.snippet, ...(localTags.get(hit) ?? [])].some(field => contains(literal(field), tag))));
  const index = prepare(visible.map(hit => {
    const { id, title, snippet } = hit;
    const tags = localTags.get(hit) ?? [];
    const aliases = parsed.required.filter(tag => {
      if (!/^[a-z0-9_]+$/i.test(tag) || tag.length > 128) return false;
      const parts = tag.replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-z\d])([A-Z])/g, '$1 $2').split(/[ _]+/).filter(Boolean);
      return parts.length > 1 && ['', ' ', '_'].some(separator =>
        [title, snippet, ...tags].some(field => contains(literal(field), parts.join(separator))));
    });
    return { id, title, content: snippet, aliases: [...new Set([...aliases, ...tags])].slice(0, 32) };
  }));
  const ranked = index.search(opts.query).map(id => fused.find(h => h.id === id));
  if (parsed.required.length || parsed.excluded || dotted.length) return ranked;
  return [...new Set([...ranked, ...fused])].slice(0, 4);
}

async function lookup(opts) {
  if (opts.mode === 'reviewed' || opts.mode === 'checked') {
    const { decisionLookup } = await import('./guidance.mjs');
    const result = await decisionLookup(opts);
    console.log(JSON.stringify(result));
    if (result.status !== 'ok') process.exitCode = 1;
    return;
  }
  if (opts.mode === 'project' && !hybridInstalled()) {
    console.log(JSON.stringify({status:{project:'off'},hits:[]}));
    return;
  }
  const sources = opts.mode === 'hybrid' ? ['live', 'local'] : [opts.mode];
  // A cold unified lookup must check vault protection before disclosing the query.
  const deadline = performance.now() + (['unified','project'].includes(opts.mode) ? 3000 : budgetMs);
  // Insertion order breaks rank ties in favor of live results, regardless
  // of which source finishes first. Streaming consumers replace the preview.
  const results = Object.fromEntries(sources.map(source => [source, null]));
  await Promise.all(sources.map(async source => {
    const local = source === 'local' ? await localIndex(opts) : undefined;
    // A different search parser might discard the required project anchors.
    const result = local ?? (source === 'local' && !opts['cli-local']
      ? { status: 'unavailable', hits: [] } : await search(source, opts, deadline));
    results[source] = result;
    if (opts.stream && source === 'local' && result.hits.length && results.live === null) {
      console.log(JSON.stringify({ vaultId: opts.vault, status: { live: 'pending', local: result.status },
        hits: merge({ local: result }, opts), final: false }));
    }
  }));
  const status = Object.fromEntries(sources.map(source => [source, results[source].status]));
  const hits = merge(results, opts);
  const route = results.project?.route ?? results.unified?.route;
  console.log(JSON.stringify({ vaultId: opts.vault ?? results.project?.vaultId, status, hits, ...(route ? { route } : {}), ...(opts.stream && { final: true }) }));
  if (!hits.length && sources.some(source => status[source] !== 'ok')) process.exitCode = 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let opts;
  try {
    opts = options();
  } catch {
    console.error('Usage: node lookup.mjs --mode project [--evidence] -- "short query"\n       node lookup.mjs --vault <guid> [--profile <name>] [--mode local|live|hybrid|unified] [--project NAME [--approved]] [--stream] [--evidence] -- "short query"\n       node lookup.mjs --vault <guid> --profile <name> --mode reviewed|checked');
    process.exitCode = 2;
  }
  if (opts) await lookup(opts);
}
