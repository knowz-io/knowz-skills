import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tasks, modes, prompt } from './tasks.mjs';
import { localEnv, vault } from './common.mjs';

import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const bin = resolve(process.env.LAB_KNOWZ_BIN ?? '.scratch/continuity/node_modules/.bin/knowz');
export const documents = (t) => t.notes.map((note, i) => t.project + ' ' + (i + 1) + ' | ' + note + '\n');
export function seed(root) {
  const data = join(root, 'store'),
    home = join(data, 'session');
  mkdirSync(home, { recursive: true });
  const env = localEnv(home);
  const docs = tasks.flatMap(documents);
  for (let i = 0; i < 24; i++)
    docs.push('Project Atlas ' + i + ' | Operations policy for retired archive integrations.\n');
  const names = docs.map((note, i) => {
    const file = 'record' + i + '.md';
    writeFileSync(join(data, file), note);
    return file;
  });
  const cli = (...args) => execFileSync(bin, [...args, '--json'], { env, cwd: data, encoding: 'utf8' });
  cli('ingest', 'add', '--vault', vault, '--profile', 'experiment', ...names);
  for (const t of tasks) {
    const script = `import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const start=performance.now();
const scope=${JSON.stringify(vault)};
const hits=JSON.parse(execFileSync(${JSON.stringify(bin)},['local','search','${t.project}','--profile','experiment','--vault',scope,'--mode','fts','--limit','8','--json'],{env:{PATH:process.env.PATH,HOME:${JSON.stringify(home)},KNOWZ_CONFIG_DIR:${JSON.stringify(env.KNOWZ_CONFIG_DIR)},KNOWZ_FORCE_FILE_KEYSTORE:'1',NODE_NO_WARNINGS:'1'},encoding:'utf8',timeout:10000}));
const db=new DatabaseSync(${JSON.stringify(join(env.KNOWZ_CONFIG_DIR, 'local', 'experiment.db'))},{readOnly:true});
const select=db.prepare('SELECT content FROM items WHERE id=? AND vault_id=?');
const notes=hits.filter(h=>h.vaultId===scope).map(h=>select.get(h.id,scope).content.trimEnd()+'\\n').sort();
db.close();
const text=notes.join('');
appendFileSync('reads.jsonl',JSON.stringify({at:Date.now(),ms:Math.round(performance.now()-start),hits:notes.length,sha256:createHash('sha256').update(text).digest('hex')})+'\\n');
process.stdout.write(text);
`;
    writeFileSync(join(data, t.id + '.mjs'), script);
    const retrieved = execFileSync(process.execPath, [t.id + '.mjs'], { cwd: data, env, encoding: 'utf8' });
    assert.equal(retrieved, documents(t).join(''));
  }
  return {
    version: execFileSync(bin, ['--version'], { env, cwd: data, encoding: 'utf8' }).trim(),
    documents: docs.length,
    preflight: JSON.parse(
      '[' + readFileSync(join(data, 'reads.jsonl'), 'utf8').trim().split('\n').join(',') + ']',
    ),
  };
}
export function make(root, folder, t, mode) {
  const cwd = join(root, folder, t.id);
  mkdirSync(cwd, { recursive: true });
  const write = (path, text) => writeFileSync(join(cwd, path), text, { flag: 'wx' });
  write('app.mjs', t.starter);
  write('cli.mjs', t.example + '\n');
  write(
    'smoke.mjs',
    "import assert from 'node:assert/strict';\nimport * as app from './app.mjs';\n" + t.smoke + '\n',
  );
  write('TICKET.md', prompt(t, mode) + '\n');
  if (mode === 'knowz') write('lookup.mjs', readFileSync(join(root, 'store', t.id + '.mjs')));
  if (mode === 'handbook') {
    mkdirSync(join(cwd, 'handbook'));
    documents(t).forEach((note, i) => write('handbook/' + i + '.md', note));
  }
  return cwd;
}
export const matrix = tasks.flatMap((t, i) =>
  modes.map((mode, j) => ({ folder: ['one', 'two', 'three'][(j + 3 - i) % 3], task: t.id, mode })),
);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(process.argv[2]);
  const info = seed(root);
  for (const row of matrix)
    make(
      root,
      row.folder,
      tasks.find((t) => t.id === row.task),
      row.mode,
    );
  writeFileSync(join(root, 'seed.json'), JSON.stringify({ info, matrix }, null, 2));
  console.log(JSON.stringify({ info, matrix }));
}
