// Pure candidate selector. Caller supplies ONE preauthorized partition of
// currently eligible rows. Never infer a permission or output a rule here.
const stop = new Set(
  'a an the who whom what when where why whose how which would could should does can do did has have had been was were are if is am and of in on or at to for our i it my by their this with we as they them will you from me us so into be there s t please still now that then than must may about new its need needful use under only get gets tell up your required should many much have go'.split(
    ' ',
  ),
);
const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const phrase = (s) => ' ' + normalize(s).join(' ') + ' ';
// Preserve punctuation within protected identifiers and quoted text.
function literal(value) {
  return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}
function contains(field, value) {
  const term = literal(value.replace(/^"|"$/g, ''));
  if (!term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^\\p{L}\\p{N}_])' + escaped + '(?![\\p{L}\\p{N}_])', 'u').test(field);
}
function stem(w) {
  if (w.length < 4) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.endsWith('ss')) return w;
  if (w.endsWith('ship') && w.length > 7) return w.slice(0, -4);
  return w.replace(/(ing|ed|s)$/, '').replace(/([b-df-hj-np-tv-z])\1$/, '$1');
}
function words(s) {
  const split = s.replace(/([a-z])([A-Z])/g, '$1 $2');
  return new Set(
    normalize(split)
      .filter((w) => !stop.has(w) && w.length > 1)
      .map(stem),
  );
}
function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  return dot / Math.sqrt(aa * bb) || 0;
}
const text = (s, n) => typeof s === 'string' && s.length <= n;
export function rank(query, rows, { vector, trace } = {}) {
  if (!text(query, 240) || /[\x00-\x1f\x7f]/.test(query) || !Array.isArray(rows) || rows.length > 512)
    throw Error('Invalid partition or task');
  const parsed = parseQuery(query);
  if (!parsed) return [];
  const { positive, excluded, required, q, no, raw } = parsed;
  const df = new Map(),
    unique = new Set();
  const corpus = rows.map(({ id, title, content, aliases = [] }) => {
    if (
      !text(id, 256) ||
      !id ||
      unique.has(id) ||
      !text(title, 512) ||
      !text(content, 16384) ||
      !Array.isArray(aliases) ||
      aliases.length > 32 ||
      aliases.some((a) => !text(a, 128))
    )
      throw Error('Invalid or duplicate candidate');
    unique.add(id);
    const fields = [title, content, ...aliases],
      body = words(fields.join(' '));
    for (const w of body) df.set(w, (df.get(w) ?? 0) + 1);
    return {
      id,
      title: words(title),
      body,
      fields: fields.map(literal),
      exactAliases: aliases,
      aliases: aliases.map(phrase),
      sentence: title + ' ' + content,
    };
  });
  const weight = (w) => Math.log(1 + (rows.length + 1) / ((df.get(w) ?? 0) + 1));
  const total = [...q].reduce((n, w) => n + weight(w), 0);
  const v = vector?.(positive);
  const scored = [];
  for (const item of corpus) {
    if (!required.every((tag) => item.fields.some((f) => contains(f, tag)))) continue;
    if (excluded && item.exactAliases.some((a) => contains(literal(excluded), a))) continue;
    const alias = item.aliases.some((a) => a.trim().length >= 2 && raw.includes(a));
    const hit = [...q].filter((w) => item.body.has(w));
    // A matching exception in a rule is different from its subject.
    const subject = words(item.sentence.split(/\b(?:except|excluding|exclude|other than)\b/i)[0]);
    const penalty = [...no].filter(
      (w) => !q.has(w) && w.length >= 4 && [...subject].some((t) => t.startsWith(w)),
    ).length;
    const amount = hit.reduce((n, w) => n + weight(w) * (item.title.has(w) ? 1.2 : 1), 0);
    const ratio = amount / (total || 1);
    const similarity = vector ? cosine(v, vector(item.sentence)) : 0;
    const score = (alias ? 2 : 0) + ratio + 0.08 * hit.length + similarity * 0.65 - 0.82 * penalty;
    const strong = alias || required.length > 0 || hit.length >= 2 || ratio >= 0.48;
    const accepted = strong || similarity >= 0.57 || (hit.length > 0 && similarity >= 0.4);
    trace?.({ id: item.id, score, similarity, ratio, overlap: hit.length, accepted });
    if (accepted && score > 0) scored.push({ id: item.id, score });
  }
  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return scored
    .filter((r) => r.score >= scored[0].score - 0.55)
    .slice(0, 4)
    .map(({ id }) => ({ id }));
}

export { words, literal, contains, phrase };
export function parseQuery(query) {
  const normalized = query.normalize('NFKC');
  if ((normalized.match(/"/g) ?? []).length % 2) return null;
  // Mask quoted spans before looking for negation, retaining original offsets.
  const masked = normalized.replace(/"[^"]*"/g, (s) => ' '.repeat(s.length));
  const match = /\b(?:not|excluding|instead of|rather than|except)\b\s+([^,?.!]+)/i.exec(masked);
  const positive = match
    ? normalized.slice(0, match.index) + normalized.slice(match.index + match[0].length)
    : normalized;
  const excluded = match
    ? normalized.slice(match.index + match[0].length - match[1].length, match.index + match[0].length)
    : '';
  const required = [...positive.matchAll(/"[^"]+"|[\p{L}\p{N}_]+(?:[.:/-][\p{L}\p{N}_]+)*/gu)]
    .map((m) => m[0])
    .filter(
      (w) =>
        w.startsWith('"') ||
        /[a-z][A-Z]|[A-Z]{2}[a-z]|\w_\w|\w\.\w/.test(w) ||
        // A hyphenated quantity may appear as prose in the source.
        // Preserve explicit quotes, dotted versions and ticket-style ids.
        (/\d/.test(w) && /\p{L}/u.test(w) && !/^\d+-[a-z]{2,}$/.test(w)),
    );
  if (required.some((t) => !normalize(t).length)) return null;
  const q = words(positive),
    no = words(excluded),
    raw = phrase(positive);
  if ((positive.match(/"/g) ?? []).length % 2 || (!q.size && !required.length)) return null;
  return { positive, excluded, required, q, no, raw };
}
