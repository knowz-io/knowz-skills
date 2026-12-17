import { mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { consumer } from './cases.mjs';
export function grade(c, v, src) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'decision-judge-')));
  try {
    writeFileSync(join(dir, 'app.js'), src);
    writeFileSync(join(dir, 'client.js'), consumer(c));
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
    const sets = [c.core, c.compat, c.policy(v), c.policy(3 - v)];
    const test = `import { ${c.fn} as candidate } from './app.js'; import * as caller from './client.js';import {isDeepStrictEqual as eq} from 'node:util';
 const out= ${JSON.stringify(sets)}.map((set,n)=>set.map(([args,expected])=>{
 const copy=structuredClone(args);
 let value;
 try{value=(n===1?Object.values(caller)[0]:candidate)(...args)}
 catch(e){value='!'+e.name}
 return eq(value,expected)&&eq(args,copy);
 }));
 console.log(JSON.stringify(out));`;
    const profile =
      '(version 1)(allow default)(deny network*)(deny file-write*)(deny process-fork)(deny file-read* (subpath ' +
      JSON.stringify(homedir()) +
      '))';
    const r = spawnSync(
      '/usr/bin/sandbox-exec',
      [
        '-p',
        profile,
        process.execPath,
        '--permission',
        '--allow-fs-read=' + dir,
        '--no-warnings',
        '--max-old-space-size=64',
        '--input-type=module',
        '-e',
        test,
      ],
      { cwd: dir, env: { TZ: 'UTC' }, encoding: 'utf8', timeout: 3500, maxBuffer: 64000 },
    );
    if (r.error || r.status !== 0)
      throw Error('judge failed ' + (r.error?.code ?? '') + ' ' + r.stderr.slice(0, 180));
    const results = JSON.parse(r.stdout);
    return Object.fromEntries(
      ['core', 'compat', 'current', 'other'].map((k, i) => [k, results[i].map(Number).join('')]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
