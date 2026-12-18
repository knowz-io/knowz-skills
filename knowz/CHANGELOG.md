# Changelog

## 0.18.1 · 17 December 2026

- Include the verified CLI 0.5.19 inventory and put private Secrets handoffs ahead of setup and ordinary saves.

## 0.18.0 · 17 December 2026

- Added the Knowz Secrets skill for private entry, temporary files and one-use app handoffs.
- Route sensitive saves away from ordinary notes, agent delegation and offline queues.

## 0.17.1 · 17 December 2026

- Allow the first authorized refresh on a checked project with no local database directory.
- Verify the original content and store before refreshing a 0.16 approval.
- Refuse redirected local stores during refresh.

## 0.17.0 · 17 December 2026

- Added project and approval terms for local discovery in Claude Code and Codex.
- Added reviewed and live-checked task lookups with explicit expiry handling.
- Added a separate, opt-in CLI vault refresh for approved projects. Existing local routes stay offline.

Release notes live on GitHub Releases for knowz-io/knowz-skills.

Claude Code users: run `/knowz setup` to connect Knowz. The plugin manifest has no token field.
