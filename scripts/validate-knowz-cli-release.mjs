#!/usr/bin/env node
// Compare against verified release assets, then exercise only disposable projects/HOMEs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const options = {};
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  assert.ok(
    ["--claude", "--codex", "--package-root", "--upgrade-from"].includes(args[i]) && args[i + 1],
    "Use --claude RELEASE_SKILL --codex RELEASE_SKILL [--package-root INSTALLED_MCP_PACKAGE] [--upgrade-from OLD_PACKAGE_ROOT]",
  );
  options[args[i].slice(2)] = resolve(args[i + 1]);
}
assert.ok(
  options.claude && options.codex,
  "Both verified release skill assets are required.",
);
const upstream = Object.fromEntries(
  ["claude", "codex"].map((platform) => [
    platform,
    readFileSync(options[platform], "utf8"),
  ]),
);
const packageRoot = options["package-root"] ?? join(repo, "knowz");
assert.equal(
  JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")).name,
  "@knowzai/mcp",
);
const metadata = (text) => {
  const found = text.match(
    /CLI release: `([^`]+)`\. Manifest SHA-256: `([a-f0-9]{64})`/,
  );
  assert.ok(
    found,
    "Expected verified release skill metadata, not a workspace preview.",
  );
  return { version: found[1], manifest: found[2] };
};
const release = metadata(upstream.claude);
assert.deepEqual(metadata(upstream.codex), release);
assert.equal(
  upstream.claude.split("---").slice(2).join("---"),
  upstream.codex.split("---").slice(2).join("---"),
  "Claude and Codex release bodies must match.",
);
assert.ok(upstream.claude.includes(`npm i -g @knowzai/cli@${release.version}`));
assert.doesNotMatch(upstream.codex.split("---")[1], /allowed-tools|user-invocable/);

// The Claude directory requires a short, permission-neutral copy. Both plugin
// variants support newer compatible CLIs. Pin all four inputs independently.
const pins = JSON.parse(readFileSync(join(repo, "scripts/knowz-cli-skill-digests.json"), "utf8"));
assert.equal(release.version, pins.version);
assert.equal(release.manifest, pins.manifest);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const expected = {};
for (const [platform, path] of [
  ["claude", "knowz/skills/knowz-cli/SKILL.md"],
  ["codex", "plugins/knowz/skills/knowz-cli/SKILL.md"],
]) {
  const text = readFileSync(join(repo, path), "utf8");
  assert.equal(digest(upstream[platform]), pins[platform].release, platform + " release drift");
  assert.equal(digest(text), pins[platform].plugin, platform + " plugin drift");
  const secrets = upstream[platform].match(/## Secrets and credentials[\s\S]+?(?=## Step 1)/);
  assert.ok(secrets && text.includes(secrets[0]), platform + " Secrets guidance must match the release");
  const setup = upstream[platform].match(/## Setting up coding clients in a project[\s\S]+?(?=## Step 2)/);
  assert.ok(setup && text.includes(setup[0]), platform + " setup must match the release");
  assert.ok(text.includes("newer CLI is fine"));
  if (platform === "codex") assert.deepEqual(metadata(text), release);
  else assert.ok(text.includes(`Written against CLI ${release.version}.`));
  expected[platform] = text;
}
assert.equal(
  readFileSync(join(packageRoot, "skills/knowz-cli/SKILL.md"), "utf8"),
  expected.claude,
  "Installed MCP package must include the reviewed Claude directory skill.",
);

const sandbox = mkdtempSync(join(tmpdir(), "knowz released skill lifecycle "));
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
try {
  for (const platform of ["claude", "codex", "gemini"]) {
    const project = join(sandbox, `${platform} project ü`);
    const home = join(sandbox, `${platform} home ü`);
    mkdirSync(project, { recursive: true });
    mkdirSync(home, { recursive: true });
    const codexConfig = join(home, ".codex/config.toml");
    const geminiConfig = join(project, ".gemini/settings.json");
    const unrelatedMcp = { url: "http://127.0.0.1:9/unrelated" };
    write(
      codexConfig,
      '[mcp_servers.unrelated]\nurl = "http://127.0.0.1:9/unrelated"\n',
    );
    write(
      geminiConfig,
      JSON.stringify({
        theme: "preserve",
        mcpServers: { unrelated: unrelatedMcp },
      }),
    );
    const sentinels = new Map([
      [join(project, "knowz-vaults.md"), "# user vault routing\n"],
      [join(project, "knowz-pending.md"), "# user pending knowledge\n"],
      [
        join(project, ".agents/skills/knowz-user-owned/SKILL.md"),
        "# unrelated prefixed skill\n",
      ],
      [
        join(project, ".claude/skills/work/SKILL.md"),
        "# other product skill\n",
      ],
      [join(project, ".claude/agents/analyst.md"), "# other product agent\n"],
      [join(home, ".config/knowz/config.json"), '{"profile":"preserve"}\n'],
      [join(home, ".knowz/config.json"), '{"profile":"preserve"}\n'],
    ]);
    for (const [path, text] of sentinels) write(path, text);
    const environment = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      CODEX_HOME: join(home, ".codex"),
      CLAUDE_CONFIG_DIR: join(home, ".claude"),
      XDG_CONFIG_HOME: join(home, ".config"),
      APPDATA: join(home, "AppData/Roaming"),
      LOCALAPPDATA: join(home, "AppData/Local"),
      KNOWZ_CONFIG_DIR: join(home, ".config/knowz"),
      KNOWZ_API_KEY: "",
    };
    const invoke = (operation, source = packageRoot) => {
      const result = spawnSync(
        process.execPath,
        [
          join(source, "bin/knowz-mcp.mjs"),
          operation,
          "--target",
          project,
          "--platforms",
          platform,
          "--force",
          "--mcp-key",
          "test-only-release-skill-key",
          "--mcp-endpoint",
          "http://127.0.0.1:9/mcp",
        ],
        { cwd: project, env: environment, encoding: "utf8", timeout: 30_000 },
      );
      assert.equal(
        result.status,
        0,
        `${platform} ${operation} failed: ${result.stderr}`,
      );
    };
    const skill = join(
      project,
      platform === "claude"
        ? ".claude/skills/knowz-cli/SKILL.md"
        : ".agents/skills/knowz-cli/SKILL.md",
    );
    const variant = platform === "claude" ? "claude" : "codex";
    const preserved = () => {
      for (const [path, text] of sentinels)
        assert.equal(
          readFileSync(path, "utf8"),
          text,
          `${platform} changed unrelated ${path}`,
        );
      assert.ok(
        readFileSync(codexConfig, "utf8").includes(
          '[mcp_servers.unrelated]\nurl = "http://127.0.0.1:9/unrelated"',
        ),
      );
      const settings = JSON.parse(readFileSync(geminiConfig, "utf8"));
      assert.equal(settings.theme, "preserve");
      assert.deepEqual(settings.mcpServers.unrelated, unrelatedMcp);
    };
    if (options["upgrade-from"]) {
      invoke("install", options["upgrade-from"]);
      preserved();
    }
    const operations = options["upgrade-from"] ? ["upgrade", "upgrade"] : ["install", "install", "upgrade"];
    for (const operation of operations) {
      invoke(operation);
      assert.equal(
        readFileSync(skill, "utf8"),
        expected[variant],
        `${platform} ${operation} changed the reviewed plugin skill bytes.`,
      );
      for (const file of ["scripts/cli-read.mjs", "scripts/guidance.mjs", "scripts/memory.mjs", "scripts/lookup.mjs", "scripts/context.mjs", "scripts/imports.mjs", "scripts/rules.mjs", "references/memory.md", "references/guidance.md"]) {
        assert.deepEqual(
          readFileSync(join(dirname(skill), "../knowz-auto", file)),
          readFileSync(join(repo, "knowz/skills/knowz-auto", file)),
          platform + " installed helper drift in " + file,
        );
      }
      for (const name of platform === 'claude' ? ['knowz', 'knowz-auto'] :
        ['knowz-search', 'knowz-ask', 'knowz-browse', 'knowz-auto', 'knowz-setup']) {
        const guidance = readFileSync(join(dirname(skill), '..', name, 'SKILL.md'), 'utf8');
        assert.match(guidance, /--research --explain --json/);
        assert.match(guidance, /missing binding is not a connection failure/i);
        assert.doesNotMatch(guidance, /use another one whose vault list/);
      }
      if (platform === 'gemini')
        assert.match(readFileSync(join(project, '.gemini/commands/knowz/search.toml'), 'utf8'), /discovery without setup/);
      // Exercise the installed module graph, including the CLI runner. An
      // unconfigured project must never try a remote lookup or return text.
      const lookup = join(dirname(skill), "../knowz-auto/scripts/lookup.mjs");
      const check = spawnSync(
        process.execPath,
        [lookup, "--mode", "checked", "--vault", "10000000-0000-0000-0000-000000000001", "--profile", "fixture"],
        { cwd: project, env: { ...environment, PATH: "" }, encoding: "utf8", timeout: 4000 },
      );
      assert.equal(check.status, 1, check.stderr);
      const response = JSON.parse(check.stdout);
      assert.equal(response.status, "off");
      assert.equal(response.retry, false);
      assert.deepEqual(response.hits, []);
      const manifestPath = join(
        project,
        platform === "claude"
          ? ".claude/.knowz-managed.json"
          : ".agents/skills/.knowz-managed.json",
      );
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      assert.ok(
        (manifest.skills ?? manifest.entries).includes("knowz-cli"),
        `${platform} must explicitly own the installed CLI skill.`,
      );
      preserved();
    }
    invoke("uninstall");
    assert.equal(
      existsSync(skill),
      false,
      `${platform} must remove its owned released CLI skill.`,
    );
    preserved();
  }
  console.log(
    `Released CLI ${release.version} release and plugin digests plus isolated Claude/Codex/Gemini lifecycle passed.`,
  );
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
