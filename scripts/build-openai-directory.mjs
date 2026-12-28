#!/usr/bin/env node
// Checks openai/knowz against OpenAI's submission limits and zips it with plugin.json at the root.
// Limits: https://developers.openai.com/plugins/deploy/submission (manifest fields).
//
//   node scripts/build-openai-directory.mjs [--check] [--out <file.zip>]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = join(ROOT, 'openai', 'knowz');
const LISTING = 'app-6aaf06f249cc81919ddf79aaee4b660c';

const walk = (dir, base = '') =>
  readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]))
    .sort();

const ALLOWED = /^(plugin\.json|mcp\.json|LICENSE|assets\/[\w-]+\.png|skills\/([\w-]+)\/SKILL\.md)$/;

export function problems(src = SRC) {
  const out = [];
  const bad = (ok, message) => ok || out.push(message);
  const files = walk(src);
  for (const file of files) bad(ALLOWED.test(file), `${file}: not allowed in the package`);

  const plugin = JSON.parse(readFileSync(join(src, 'plugin.json'), 'utf8'));
  const openai = plugin.extensions?.['com.openai'] ?? {};
  const ui = openai.interface ?? {};
  bad(plugin.name === LISTING, `name: must stay ${LISTING}, the name OpenAI gave the existing listing`);
  bad(/^\d+\.\d+\.\d+$/.test(plugin.version ?? ''), 'version: must be x.y.z');
  bad((plugin.keywords ?? []).length <= 25, 'keywords: at most 25');
  for (const [key, max] of [['displayName', 30], ['shortDescription', 30], ['longDescription', 4000], ['developerName', 80], ['category', 80]]) {
    bad(typeof ui[key] === 'string' && ui[key].length > 0 && ui[key].length <= max, `${key}: required, at most ${max} characters`);
  }
  for (const key of ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL']) {
    bad(/^https:\/\/[^@\s]+$/.test(ui[key] ?? ''), `${key}: required https address`);
  }
  const prompts = ui.defaultPrompt ?? [];
  bad(prompts.length <= 3 && new Set(prompts).size === prompts.length && prompts.every((p) => p.length <= 128), 'defaultPrompt: at most 3 different prompts of 128 characters');
  for (const [kind, count, keys] of [
    ['positive', 5, ['description', 'prompt', 'tools_triggered', 'expected_behavior']],
    ['negative', 3, ['description', 'prompt', 'expected_behavior']],
  ]) {
    const cases = openai.review?.test_cases?.[kind] ?? [];
    bad(cases.length === count, `test_cases.${kind}: exactly ${count}`);
    cases.forEach((c, i) => keys.forEach((key) => bad(typeof c[key] === 'string' && c[key].trim(), `test_cases.${kind}[${i}].${key}: required`)));
  }
  for (const key of ['logo', 'composerIcon']) {
    const path = join(src, ui[key] ?? 'missing');
    if (!existsSync(path)) { out.push(`${key}: file missing`); continue; }
    const png = readFileSync(path);
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    bad(w === h && w >= 48 && w <= 4096 && png.length <= 5 * 1024 * 1024, `${key}: must be square, 48 to 4096 pixels, at most 5 MiB`);
  }
  for (const key of ['test_credentials', 'reviewer_instructions']) bad(!JSON.stringify(plugin).includes(`"${key}"`), `${key}: belongs in the portal`);

  const servers = Object.values(JSON.parse(readFileSync(join(src, 'mcp.json'), 'utf8')).mcpServers);
  bad(servers.length === 1, 'mcp.json: exactly one server');
  for (const server of servers) {
    bad(server.url === 'https://mcp.knowz.io/mcp' && !server.headers, 'mcp.json: the Knowz server, with no headers');
    bad(!server.extensions, 'mcp.json: no sign-in settings, the listing already has them');
  }

  for (const file of files.filter((f) => f.endsWith('/SKILL.md'))) {
    const text = readFileSync(join(src, file), 'utf8');
    bad(text.startsWith(`---\nname: ${file.split('/')[1]}\ndescription:`), `${file}: name must match its folder`);
    bad(!/knowz-(secrets|session|setup|cli)|ukz_|bearer/i.test(text), `${file}: points at something the package does not have`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = problems();
  if (found.length) {
    console.error(found.join('\n'));
    process.exit(1);
  }
  if (!process.argv.includes('--check')) {
    const flag = process.argv.indexOf('--out');
    const zip = resolve(flag > -1 ? process.argv[flag + 1] : join(ROOT, 'dist', 'knowz-openai.zip'));
    mkdirSync(dirname(zip), { recursive: true });
    rmSync(zip, { force: true });
    execFileSync('zip', ['-q', '-X', zip, ...walk(SRC)], { cwd: SRC });
    console.log(zip);
  } else console.log('openai/knowz: OK');
}
