// Live, opt-in, read-only. Do not print titles, snippets, IDs or profile names.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [baseline, candidate] = process.argv.slice(2);
if (process.env.KNOWZ_AUTHORIZED_RESEARCH !== '1' || !baseline || !candidate) {
  throw Error(
    'Authorize these public terms on the active profile, then set KNOWZ_AUTHORIZED_RESEARCH=1 and supply absolute paths to both CLI binaries.',
  );
}
const directory = mkdtempSync(join(tmpdir(), 'knowz-research-'));
try {
  for (const [name, terms] of [
    ['original', 'Knowz app framework HereForever Safe Questions shared mobile architecture'],
    ['focused', 'Knowz App Framework'],
    ['control', 'iOS'],
  ]) {
    for (let i = 0; i < 4; i++) {
      // Alternate order to reduce the effect of server load and any service caching.
      for (const mode of i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
        const updated = mode === 'candidate';
        const started = performance.now();
        const results = JSON.parse(
          execFileSync(
            updated ? candidate : baseline,
            ['search', terms, ...(updated ? ['--research'] : []), '--explain', '--json'],
            { cwd: directory, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] },
          ),
        );
        const elapsedMs = Math.round(performance.now() - started);
        const pattern = name === 'control' ? /\biOS\b/i : /\bApps? Framework\b/i;
        const ranks = results.flatMap((row, index) => (pattern.test(row.title) ? [index + 1] : []));
        console.log(
          JSON.stringify({
            name,
            mode,
            i,
            elapsedMs,
            count: results.length,
            vaults: new Set(results.map((row) => row.vaultId)).size,
            ranks,
          }),
        );
      }
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
