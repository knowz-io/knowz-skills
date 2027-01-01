# Changelog

## 0.24.5 · 1 January 2027

- In `knowz-admin`, report a problem or an idea to Knowz in private with `knowz issue` (CLI 0.5.39 and newer), then follow and answer it. The exact text is shown first and nothing is sent without a yes. The public tracker stays the second way.

## 0.24.4 · 31 December 2026

- Answer ordinary questions from Search results. Reserve Ask and Chat for requested or efficient server summaries. Keep the selected scope and skip duplicate synthesis calls.

## 0.24.3 · 31 December 2026

- Offer reusable parallel reporting instructions for Codex and Claude Code. Include a shared Feature example, scoped run IDs and guidance for handling overlapping changes.

## 0.24.2 · 30 December 2026

- Read parallel work returned by a report and coordinate overlapping changes across approved project features. Older CLIs can still check activity separately.

## 0.24.1 · 30 December 2026

- Check shared work with independent readers and request a review through existing milestones. Includes a fallback for older clients.

## 0.24.0 · 27 December 2026

- Keep project names, approval labels, quoted phrases and code identifiers intact during scoped local search. Require evidence for the topic even when relaxing a query.
- Use `--mode browse` with an explicit project to list local candidates without a search term. A label alone grants no permission.
- Use `knowz-session` for owner briefs, returning to an existing item and opt-in progress reports on supported CLI versions. Installing the skill starts no reporting.

## 0.23.0 · 22 December 2026

- Share small project parameters between Claude Code and Codex after local owner review. The optional prompt hook supports seven-day approvals, corrections, withdrawal and offline export. No hook is installed automatically.
- See [Portable project decisions](skills/knowz-auto/references/portable.md) for setup, limits and removal.

### Also included from the 0.22.0 development cycle

- Default new private secrets to managed storage in the selected workspace and preserve owner-held vaults.
- Support one-use creation, rotation and delivery through an isolated host using the Knowz API and crypto SDKs.
- Start authorized research in an unbound workspace without installing project preferences. Use explicit discovery on CLI 0.5.24+ or ordinary search on 0.5.23 with its profile default.
- Remove automatic cloud overrides and identity fallback. Update Claude, Codex, Gemini and MCP routing. Use CLI 0.5.24+ for live coding routes without hybrid settings.

## 0.21.0 · 21 December 2026

- Set up project search using `knowz hybrid` in CLI 0.5.23. Choose cloud fallback or private queries and grant automatic coding lookup separately.
- Claude Code and Codex use the same project preference without editing a routing file. The helper checks the returned vault, reports source and age and stops after three seconds.
- Keep explicit routing, local-only discovery, reviewed guidance and live verification independent. See the README for diagnosis and removal.

## 0.20.0 · 21 December 2026

- Add opt-in unified coding lookup for a named CLI profile and ordinary vault. CLI 0.5.22+ searches a private local snapshot, sends misses online and refreshes text in the background.
- Show the source and cache age when available. Keep local, live, hybrid and approved decision modes intact. No new hook or default permission.
- Update Claude Code, Codex and installer guidance for the CLI 0.5.22 command inventory.

## 0.19.2 · 20 December 2026

- Guide private licenses and credentials into Managed by Knowz when selected. Preserve client custody for existing encrypted vaults and check CLI support before suggesting commands.

## 0.19.1 · 20 December 2026

- Update Claude Code, Codex and installer guidance for the released CLI 0.5.20. Use the opt-in SQLite evidence flag for mandatory code identifiers and quoted phrases. Keep live checks for decisions that can change between sessions.

## 0.19.0 · 20 December 2026

- Let Claude Code and Codex check one explicitly approved project decision through the Knowz CLI on demand. A changed note, denial, cancellation or timeout withholds the decision. The optional MCP reader stays offline by default.
- Improve scoped local retrieval, handle busy SQLite stores conservatively and preserve pending memory review during temporary file failures.
- Add opt-in inspection of explicitly selected JavaScript and TypeScript callers. Include a synthetic cross-agent handoff harness and reproducible evidence in the skills repository.
- No automatic background process or new permissions. The checked reader uses your CLI profile. Managed enterprise authorization remains experimental and disabled.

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
