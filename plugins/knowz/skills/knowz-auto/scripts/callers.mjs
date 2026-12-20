// Optional offline ESM caller discovery. Consume only the host's explicit file
// allowlist. Never execute a source module, load project dependencies or crawl.
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const extensions = ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs'];
const blocked = (status) => ({ status, callers: [], dependencies: [] });
function sources(root, names) {
  const source = new Map();
  let bytes = 0;
  for (const name of names) {
    if (
      typeof name !== 'string' ||
      name.length > 240 ||
      !extensions.includes(posix.extname(name)) ||
      name
        .split('/')
        .some((part) => !/^[-a-z0-9_$@][.a-z0-9_$@ -]*$/i.test(part) || part.toLowerCase() === 'node_modules')
    )
      throw Error();
    const path = join(root, name);
    if (realpathSync(dirname(path)) !== dirname(path)) throw Error();
    const stat = lstatSync(path);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      realpathSync(path) !== path ||
      stat.size > 262144 ||
      (bytes += stat.size) > 2097152
    )
      throw Error();
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const opened = fstatSync(fd);
      if (
        opened.dev !== stat.dev ||
        opened.ino !== stat.ino ||
        opened.size !== stat.size ||
        opened.nlink !== 1
      )
        throw Error();
      const data = readFileSync(fd);
      if (data.length !== stat.size || data.includes(0)) throw Error();
      source.set(name, new TextDecoder('utf8', { fatal: true, ignoreBOM: true }).decode(data));
    } finally {
      closeSync(fd);
    }
  }
  return { source, snapshot: sha(JSON.stringify([...source].map(([file, text]) => [file, sha(text)]))) };
}

// The CLI distribution already ships Web Tree-sitter and its grammars. Pin
// reviewed bytes instead of resolving executable modules from an input tree.
const parserRoot = ['0.5.20', '0.5.19']
  .map((version) => join(homedir(), '.knowz', 'cli', version, 'node_modules'))
  .find((dir) => existsSync(join(dir, 'web-tree-sitter/tree-sitter.js')));
const grammarHashes = {
  javascript: '63812b9e275d26851264734868d27a1656bd44a2ef6eb3e85e6b03728c595ab5',
  typescript: '8515404dceed38e1ed86aa34b09fcf3379fff1b4ff9dd3967bcd6d1eb5ac3d8f',
  tsx: '6aa3b2c70e76f5d48eafef1093e9c4de383e13f2fdde2f4e9b98a378f6a8f1b6',
};
function asset(path, hash) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error();
  const data = readFileSync(path);
  if (sha(data) !== hash) throw Error();
  return data;
}
let runtime;
async function start() {
  const js = join(parserRoot, 'web-tree-sitter/tree-sitter.js');
  asset(js, 'd4fc466df6358055253bc4cdaab23cdf84fe00741fa5a4ff56506c06c533da42');
  const wasmBinary = asset(
    join(parserRoot, 'web-tree-sitter/tree-sitter.wasm'),
    'f38dcc4b43b818f9a0785bc1c6d5611a75ac4cdd428ff3f02757c34ca4e46d7f',
  );
  const { Parser, Language } = await import(pathToFileURL(js).href);
  await Parser.init({ wasmBinary });
  return { Parser, Language, languages: new Map() };
}
async function parserFor(file) {
  const kind = file.endsWith('.tsx') ? 'tsx' : file.endsWith('ts') ? 'typescript' : 'javascript';
  const { Parser, Language, languages } = await (runtime ??= start());
  if (!languages.has(kind)) {
    const bytes = asset(
      join(parserRoot, 'tree-sitter-wasms/out/tree-sitter-' + kind + '.wasm'),
      grammarHashes[kind],
    );
    languages.set(kind, Language.load(new Uint8Array(bytes)));
  }
  const parser = new Parser();
  parser.setLanguage(await languages.get(kind));

  return parser;
}

const field = (n, key) => n.childForFieldName(key);
const token = (n, key) => n.children.some((c) => c.type === key);
const child = (n, key) => n.namedChildren.find((c) => c.type === key);
function localPath(file, spec, files) {
  if (!/^\.{1,2}\//.test(spec)) return;
  const key = posix.join(posix.dirname(file), spec);
  if (files.has(key)) return key;
  // TS source often uses the emitted JS extension. Decline ambiguous matches.
  const ext = posix.extname(key);
  const stem = ext ? key.slice(0, -ext.length) : key;
  const candidates =
    ext === '.js'
      ? [stem + '.ts', stem + '.tsx']
      : ext === '.mjs'
        ? [stem + '.mts']
        : ext
          ? []
          : extensions.flatMap((e) => [key + e, key + '/index' + e]);
  const found = candidates.filter((candidate) => files.has(candidate));
  if (found.length === 1) return found[0];
}

function facts(root, file, files) {
  const imports = new Map(),
    exports = new Map(),
    stars = [],
    calls = [],
    dependencies = new Set();
  const direct = (name) => ({ local: name });
  for (const node of root.namedChildren) {
    if (!['import_statement', 'export_statement'].includes(node.type) || token(node, 'type')) continue;
    const src = field(node, 'source');
    const from = src && localPath(file, src.text.slice(1, -1), files);
    if (from) dependencies.add(from);
    if (node.type === 'import_statement') {
      const clause = child(node, 'import_clause');
      for (const item of clause?.namedChildren ?? []) {
        if (item.type === 'identifier') imports.set(item.text, { from, name: 'default' });
        if (item.type === 'namespace_import')
          imports.set(child(item, 'identifier').text, { from, name: '*' });
        if (item.type === 'named_imports')
          for (const part of item.namedChildren) {
            if (part.type !== 'import_specifier' || token(part, 'type')) continue;
            const name = field(part, 'name').text;
            imports.set(field(part, 'alias')?.text ?? name, { from, name });
          }
      }
      continue;
    }
    const clause = child(node, 'export_clause');
    if (clause)
      for (const part of clause.namedChildren) {
        if (part.type !== 'export_specifier' || token(part, 'type')) continue;
        const name = field(part, 'name').text;
        exports.set(field(part, 'alias')?.text ?? name, src ? { from, name } : direct(name));
      }
    if (token(node, '*')) stars.push(from);
    const decl = field(node, 'declaration');
    const value = field(node, 'value');
    if (token(node, 'default')) {
      const name = decl && field(decl, 'name')?.text;
      exports.set('default', direct(name ?? (value?.type === 'identifier' ? value.text : 'default')));
    } else if (decl) {
      const declarations = decl.namedChildren.filter((n) => n.type === 'variable_declarator');
      for (const d of declarations.length ? declarations : [decl]) {
        const name = field(d, 'name');
        if (name?.type === 'identifier') exports.set(name.text, direct(name.text));
      }
    }
  }

  // Collect lexical shadow ranges first so a call before a declaration in the
  // same block cannot accidentally resolve to an imported name.
  const shadows = new Map();
  function shadow(scope, pattern) {
    if (!pattern || !scope) return;
    if (pattern.type === 'formal_parameters') {
      for (const p of pattern.namedChildren) shadow(scope, p);
      return;
    }
    if (
      ['required_parameter', 'optional_parameter', 'assignment_pattern', 'pair_pattern'].includes(
        pattern.type,
      )
    ) {
      shadow(scope, field(pattern, 'pattern') ?? field(pattern, 'left') ?? field(pattern, 'value'));
      return;
    }
    if (
      ['object_pattern', 'array_pattern', 'rest_pattern', 'object_assignment_pattern'].includes(pattern.type)
    ) {
      for (const p of pattern.namedChildren) shadow(scope, p);
      return;
    }
    if (['identifier', 'shorthand_property_identifier_pattern', 'type_identifier'].includes(pattern.type)) {
      const name = pattern.text;
      if (!imports.has(name)) return;
      if (!shadows.has(name)) shadows.set(name, []);
      shadows.get(name).push([scope.startIndex, scope.endIndex]);
    }
  }
  const functions =
    /^(?:arrow_function|function_declaration|function_expression|method_definition|generator_function|generator_function_declaration)$/;
  const nodes = root.descendantsOfType([
    'function_declaration',
    'function_expression',
    'generator_function',
    'generator_function_declaration',
    'arrow_function',
    'method_definition',
    'catch_clause',
    'variable_declarator',
    'class_declaration',
    'for_in_statement',
    'call_expression',
  ]);
  if (nodes.length > 16000) throw Error();
  for (const n of nodes) {
    if (functions.test(n.type) || n.type === 'catch_clause') {
      shadow(n, field(n, 'parameters') ?? field(n, 'parameter'));
      if (n.type === 'function_expression') shadow(n, field(n, 'name'));
    }
    if (n.type === 'for_in_statement') shadow(n, field(n, 'left'));
    if (
      [
        'variable_declarator',
        'function_declaration',
        'generator_function_declaration',
        'class_declaration',
      ].includes(n.type)
    ) {
      const isVar = n.parent?.type === 'variable_declaration';
      let scope = n.parent;
      while (
        scope &&
        scope.type !== 'program' &&
        !functions.test(scope.type) &&
        (isVar ||
          !['statement_block', 'for_statement', 'for_in_statement', 'switch_body'].includes(scope.type))
      )
        scope = scope.parent;
      shadow(scope, field(n, 'name'));
    }
  }
  for (const n of nodes) {
    if (n.type !== 'call_expression') continue;
    const fn = field(n, 'function');
    const id = fn.type === 'member_expression' ? field(fn, 'object') : fn;
    if (id?.type !== 'identifier' || !imports.has(id.text)) continue;
    const binding = imports.get(id.text);
    if (!binding.from || shadows.get(id.text)?.some(([a, b]) => a <= n.startIndex && n.endIndex <= b))
      continue;
    const member = fn.type === 'member_expression';
    if (member !== (binding.name === '*')) continue;
    calls.push({
      from: binding.from,
      name: member ? field(fn, 'property').text : binding.name,
      line: n.startPosition.row + 1,
    });
  }
  return { imports, exports, calls, stars, dependencies };
}

function graphResult(graph, target, symbol, snapshot, partial) {
  const dependencies = [],
    callers = [],
    memo = new Map(),
    stack = new Set();
  function origin(file, name) {
    if (!file || !graph.has(file)) {
      partial = true;
      return;
    }
    const key = file + '#' + name;
    if (memo.has(key)) return memo.get(key);
    if (stack.has(key) || stack.size >= 16) {
      partial = true;
      return;
    }
    stack.add(key);
    const unit = graph.get(file);
    const link = unit.exports.get(name);
    let result;
    if (link?.local) {
      const ref = unit.imports.get(link.local);
      result = ref ? origin(ref.from, ref.name) : file + '#' + link.local;
    } else if (link) result = origin(link.from, link.name);
    else if (name !== 'default' && unit.stars.length) {
      const choices = new Set(unit.stars.map((next) => origin(next, name)));
      if (choices.size === 1) result = [...choices][0];
      else partial = true;
    }
    stack.delete(key);
    memo.set(key, result);
    return result;
  }
  const wanted = origin(target, symbol);
  if (!wanted) return blocked('unresolved');
  for (const [file, unit] of graph) {
    for (const to of unit.dependencies) {
      if (dependencies.length === 128) {
        partial = true;
        break;
      }
      dependencies.push({ file, to });
    }
    for (const call of unit.calls) {
      if (origin(call.from, call.name) !== wanted) continue;
      if (callers.length === 64) {
        partial = true;
        break;
      }
      callers.push({ file, line: call.line });
    }
  }
  return {
    status: partial ? 'partial' : 'ok',
    scope: 'listed-files',
    resolution: 'static-esm-v1',
    snapshot,
    callers,
    dependencies,
  };
}

export async function discover(root, file, symbol, allowed = [], expected) {
  let input, names;
  try {
    if (
      !Array.isArray(allowed) ||
      allowed.length > 127 ||
      typeof symbol !== 'string' ||
      !/^[$\w]{1,128}$/.test(symbol) ||
      (expected !== undefined && !/^[a-f0-9]{64}$/.test(expected))
    )
      throw Error();
    names = [file, ...allowed].sort();
    if (new Set(names).size !== names.length) throw Error();
    root = realpathSync(root);
    input = sources(root, names);
  } catch {
    return blocked('invalid');
  }
  if (expected !== undefined && expected !== input.snapshot) return blocked('stale');
  const graph = new Map();
  let partial = false;
  const end = performance.now() + 5000;
  try {
    for (const [path, text] of input.source) {
      if (performance.now() > end) return blocked('timeout');
      const parser = await parserFor(path);
      let tree;
      try {
        tree = parser.parse(text, null, { progressCallback: () => performance.now() > end });
        if (!tree || performance.now() > end) return blocked('timeout');
        if (tree.rootNode.hasError) {
          partial = true;
          continue;
        }
        graph.set(path, facts(tree.rootNode, path, input.source));
      } finally {
        tree?.delete();
        parser.delete();
      }
    }
  } catch {
    return blocked('unavailable');
  }
  try {
    if (input.snapshot !== sources(root, names).snapshot) return blocked('stale');
  } catch {
    return blocked('stale');
  }
  return graphResult(graph, file, symbol, input.snapshot, partial);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const expected = args[0] === '--snapshot' ? args.splice(0, 2)[1] : undefined;
  const [file, symbol, ...allowed] = args;
  const result = await discover(process.cwd(), file, symbol, allowed, expected);
  console.log(JSON.stringify(result));
  if (!['ok', 'partial'].includes(result.status)) process.exitCode = 1;
}
