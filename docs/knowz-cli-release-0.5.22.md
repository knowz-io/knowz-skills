# CLI 0.5.22 skills for Knowz 0.20.0

Use the [published release](https://github.com/knowz-io/knowz-cli/releases/tag/v0.5.22) as the source for both CLI skills. Download the two SKILL files, release.json and SHA256SUMS into a temporary directory. Verify the hashes before importing anything.

Both plugin variants use the release's Secrets and project setup sections verbatim. The Claude directory keeps its short permission-neutral skill and relies on the plugin's declared MCP server. Codex and the standalone Gemini adapter use the full released inventory with reviewed adjustments. The plugin accepts newer CLI versions and keeps the missing-route error text on one line. Both variants include scoped SQLite evidence and opt-in unified search examples. The standalone installer reproduces the respective plugin files byte for byte.

For a release update, review each difference, then record the release version, command manifest hash, original file hashes and reviewed plugin hashes in `scripts/knowz-cli-skill-digests.json`. Run the following in the skills checkout with ASSETS pointing to the downloaded directory and PACKAGE_ROOT pointing to a synchronized standalone checkout or installed npm package.

```sh
(cd "$ASSETS" && grep -E 'SKILL.md|release.json' SHA256SUMS | shasum -a 256 --check)
node scripts/validate-platform-surfaces.mjs
node --test scripts/*.test.mjs
node scripts/validate-knowz-cli-release.mjs \
  --claude "$ASSETS/knowz-cli-SKILL.md" \
  --codex "$ASSETS/knowz-cli-codex-SKILL.md" \
  --package-root "$PACKAGE_ROOT"
```

The validator checks both sets of digests and runs the Claude, Codex and Gemini installation lifecycle in disposable directories. No personal profile, vault or trusted workspace is needed.
