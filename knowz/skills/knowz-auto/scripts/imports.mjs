// Optional fallback for JS hosts. Build off the request path from a trusted,
// current snapshot of allowed files. Retain paths and names, never file bodies.
// These are search candidates, not verified call edges. No module is evaluated.
import { posix } from 'node:path';

export function importIndex(files) {
  const targets = new Map(),
    defaults = new Map();
  for (const { file, text } of files) {
    if (
      typeof file !== 'string' ||
      posix.isAbsolute(file) ||
      file.split('/').includes('..') ||
      /[\\:\x00-\x1f]/.test(file) ||
      !/\.m?js$/.test(file) ||
      typeof text !== 'string' ||
      text.length > 512000
    )
      continue;
    const source = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
    const primary = source.match(/\bexport\s+default\s+(?:(?:async\s+)?function\s+)?([\w$]+)\s*(?:\(|;|$)/m);
    if (primary) defaults.set(file, primary[1]);
    const calls = new Set([...source.matchAll(/(?<![\w$.])([\w$]+)\s*\(/g)].map((m) => m[1]));
    for (const m of source.matchAll(/\bimport\s+([\w$\s{},]+?)\s+from\s*['"](\.[^'"\n]+)['"]/g)) {
      const path = posix.join(posix.dirname(file), m[2]);
      if (path === file || path.startsWith('../')) continue;
      const bindings = [];
      const first = m[1].match(/^\s*([\w$]+)/);
      if (first) bindings.push(['default', first[1]]);
      for (const part of (m[1].match(/\{([^}]+)\}/)?.[1] ?? '').split(',')) {
        const [name, local = name] = part.trim().split(/\s+as\s+/);
        if (name) bindings.push([name, local]);
      }
      for (const [name, local] of bindings) {
        if (!calls.has(local)) continue;
        if (!targets.has(path)) targets.set(path, new Map());
        const names = targets.get(path);
        if (!names.has(name)) names.set(name, new Set());
        names.get(name).add(file);
      }
    }
  }
  return (file, symbol) => {
    const names = targets.get(file);
    const found = new Set(names?.get(symbol));
    if (defaults.get(file) === symbol) for (const path of names?.get('default') ?? []) found.add(path);
    return [...found].sort();
  };
}
