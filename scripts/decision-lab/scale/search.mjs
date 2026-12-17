import { cases } from '../cases.mjs';
import { connect } from '../tenant.mjs';
import { readApproved } from './fast.mjs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { registry, local, dir } from './store.mjs';
export function resolveProject(query) {
  if (
    typeof query !== 'string' ||
    query.length > 120 ||
    !/[a-zA-Z]/.test(query) ||
    /^[\s-]|[\x00-\x1f]/.test(query)
  )
    throw Error('Invalid query');
  const tokens = query.toLowerCase().split(/[^a-z0-9]+/);
  const matches = cases.filter((c) => tokens.includes(c.topic.toLowerCase()));
  if (matches.length > 1) throw Error('Ambiguous project');
  return matches[0];
}
export function validate(row, reg, c) {
  if (!reg.items[c.key] || row.id !== reg.items[c.key] || !reg.vault || row.vaultId !== reg.vault)
    throw Error('Untrusted source');
  const prefix = 'Production | Approved | Owner decision | ' + c.topic + ' / ';
  const body = row.content?.trim();
  if (!body?.startsWith(prefix)) throw Error('Inactive decision');
  const rev = body.slice(prefix.length).match(/^[^/\n]+ \/ rev (\d+)\. .+$/);
  if (!rev) throw Error('Unrecognized record');
  return Number(rev[1]) === reg.revision ? body : null;
}
// Exact project keys use the approved record registry. Never infer authority from score.
export function lookup(query, arm, reg = registry(), open) {
  const t = performance.now();
  const c = resolveProject(query);
  let docs = [],
    source = 'none',
    rank = null;
  const db = arm === 'lag' ? 'stale' : 'dense';
  if (['hybrid', 'fts', 'vector'].includes(arm)) {
    const hits = local(db, reg.vault, 'local', 'search', query, '--mode', arm, '--limit', '5');
    if (!reg.vault || hits.some((x) => x.vaultId !== reg.vault)) throw Error('Scope violation');
    docs = hits.map((h) => ({ title: h.title, text: h.snippet }));
    if (open !== undefined) {
      if (!Number.isInteger(open) || open < 1 || open > hits.length) throw Error('No such result');
      const hit = hits[open - 1];
      const row = local(db, reg.vault, 'local', 'show', hit.id, '--content');
      if (row.id !== hit.id || row.vaultId !== reg.vault) throw Error('Scope violation');
      docs[open - 1].text = row.content;
    }
    if (c) rank = hits.findIndex((h) => h.id === reg.items[c.key]) + 1 || null;
    source = arm;
  } else if (['pinned', 'lag', 'fast', 'expired'].includes(arm)) {
    if (c) {
      const id = reg.items[c.key];
      let row;
      if (arm === 'fast' || arm === 'expired') {
        const manifest = JSON.parse(readFileSync(join(dir, 'approved.json')));
        if (arm === 'expired') manifest.expires = 0;
        row = readApproved(join(dir, 'dense.sqlite'), reg, manifest, c.key);
        if (!row)
          return {
            docs: [],
            meta: { query, source: 'blocked', rank: null, count: 0, ms: Math.round(performance.now() - t) },
          };
      } else row = local(db, reg.vault, 'local', 'show', id, '--content');

      let text = validate(row, reg, c);
      source = arm === 'fast' ? 'fast' : 'local';
      if (!text) {
        const { verify, cli } = connect();
        verify();
        text = validate(cli('knowledge', 'get', id, '--content', '--vault', reg.vault), reg, c);
        if (!text) throw Error('Revision unavailable');
        source = 'live';
      }
      docs = [{ title: c.topic + ' production owner decision', text }];
      rank = 1;
    }
  } else throw Error('Unknown mode');
  return {
    docs,
    meta: { query, open, source, rank, count: docs.length, ms: Math.round(performance.now() - t) },
  };
}
