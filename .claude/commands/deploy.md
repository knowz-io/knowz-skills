---
description: Release from a feature branch — verify, PR to main, merge, tag per plugin, publish @knowzai/mcp from the standalone repo
---

# Deploy Release (Monorepo)

Ship the current feature branch: verify, open a PR to `main`, merge, tag each released plugin, then publish the npm package if `knowz` was released. Run `/bump-version` first when a plugin needs a new version.

Releases go from a feature branch straight to `main`. The `develop` branch is not part of this flow.

## Instructions

### 1. Pre-flight

- **Branch**: `git branch --show-current` must be a feature branch, not `main`. `git fetch origin` and confirm the branch contains `origin/main`.
- **What is being released**: read `.claude-plugin/marketplace.json`. A plugin is released when its `{plugin}/v{version}` tag does not exist yet. If no version changed, merge without tagging.
- **Nothing to do**: clean tree and no commits ahead of `origin/main` → stop and say so.

### 2. Regenerate and verify

Generated copies must match their sources before anything is committed:

```bash
node scripts/sync-codex-relay-surfaces.mjs
node scripts/build-antigravity-knowzcode.mjs
node scripts/build-mcp-skills-manifest.mjs
cd knowzcode && npm test && cd ..
node --test scripts/*.test.mjs
claude plugin validate knowzcode && claude plugin validate knowz
```

Stop on any failure and show the output.

### 3. Commit and push

- Stage explicit paths (`git add -- <paths>`), never `git add -A` or `git add .`.
- Message: `{type}: {summary} ({plugin} v{version}, …)`.
- `git push -u origin {branch}`.

### 4. Open the PR

`gh pr create --base main`, with what changed for users, how it was verified, and any known gaps. Wait for the `validate` check to pass: `gh pr checks {number} --watch`.

### 5. Merge

Confirm with the user unless they have already authorized the release, then `gh pr merge {number} --merge`.

### 6. Tag and publish the GitHub releases

```bash
git checkout main && git pull --ff-only origin main
git tag knowzcode/v{version} && git push origin knowzcode/v{version}
git tag knowz/v{version} && git push origin knowz/v{version}
```

- Pushing a `knowzcode/v*` tag runs **Publish Gemini extension**, which creates the GitHub release and marks it Latest. Wait for it, then replace the notes with `gh release edit`.
- Create the `knowz` release yourself with `gh release create knowz/v{version} --latest=false`. The `knowzcode` release must stay Latest: `gemini extensions install` resolves to the Latest release.

### 7. Publish `@knowzai/mcp` (only when `knowz` was released)

`knowz-io/knowz` is the npm distribution of the `knowz` plugin. It is this repo's `knowz/` directory **plus files that exist only there**: the installer (`bin/`), its publish workflow (`.github/`), and the full `platform_adapters.md` the installer generates Codex and Gemini files from. Those files cannot live in `knowz/`, because the Claude plugin directory does not allow bundled installers.

**Never force-push a subtree split to that repo.** It would delete those files and break the npm package. Sync with the script, which keeps them and refuses to run if any is missing:

```bash
git clone https://github.com/knowz-io/knowz.git {scratch}/knowz
node scripts/sync-standalone-knowz.mjs {scratch}/knowz
cd {scratch}/knowz
node bin/knowz-mcp.mjs --version      # must print the new version
git add -A . && git status --short    # the clone holds only synced files
git commit -m "chore: release @knowzai/mcp {version}"
git push origin main
gh workflow run publish-npm.yml -R knowz-io/knowz -f dry_run=true
```

When the dry run passes, publish and confirm:

```bash
gh workflow run publish-npm.yml -R knowz-io/knowz
npm view @knowzai/mcp version
```

### 8. Summary

```
Released: {plugin} v{version} (tag, GitHub release URL) …
PR:       {url}
npm:      @knowzai/mcp {version} (only if knowz was released)
Checks:   {what ran and the result}
Open:     {anything not done}
```
