# Research from a new workspace

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault.

Use the active authenticated connection for authorized research. Start with a short topic and verify leads against current code or documentation. A managed coding hook still requires its own opt-in. A read never grants permission to save.

## What failed

CLI 0.5.23 returned exit 2 in 0.34 seconds for the original framework query with `--configured --explain --json` in an empty directory. Its strict guard correctly stopped before network access. The release help recommended that flag for agents. Search skills paired it with a stop instruction, connection guidance suggested switching accounts and a coding helper could force `--cloud` over hybrid preferences. Those paths confused separate tasks.

The active account listed 25 vaults. Removing `--configured` returned ten cloud hits. The implementation of ordinary search resolves an explicit vault, then the profile's `defaultVaultId`. Only an absent default produces an unfiltered request. Changing that fallback globally would silently expand existing scripts. The new `search --research` option explicitly selects authorized discovery. It has no effect on write commands.

## Resolution table

Apply the most restrictive applicable row. If constraints conflict, stop before sending terms. A user request for general research is independent of consent to automatic coding lookups.

| Situation | Read path | Limits and recovery |
| --- | --- | --- |
| User specifies a profile, identity or vault | Use the approved connection and `--profile NAME` or `--vault ID` as applicable | Preserve endpoint, tenant and ID. Conflicting bindings require clarification. Do not change global configuration. |
| Trusted `knowz-vaults.md` | Resolve applicable “When to query” rules. Pass one explicit ID per authorized scope. | Run independent reads concurrently. Use an authorized default or clarify if none match. The CLI detects the file and refuses unscoped discovery. It cannot interpret free-form policy. |
| Hosted `.knowz/repo.json` | `knowz search "topic" --research --explain --json` pins the bound vault | Use `repo agents search` for workflows needing a receipt. Validate profile, endpoint and vault. Reject broken bindings. |
| Hybrid project | Research requires agent consent, the same identity and a matching vault | Respect snapshot age and fallback. `--fallback none` can refresh vault data while keeping queries local. `--configured` is for required hybrid scope. `--agent` remains strict for automatic use. |
| Offline, private or protected | Approved `repo search` for local projects, scoped `local search` for authorized local stores, or `--cache-only` for approved snapshots | Never send the query online. Report missing or expired indexes separately. Request authorized local recovery. Never substitute MCP or change encryption. |
| No binding, general cloud research authorized | `knowz search "Knowz App Framework" --research --explain --json` | One search across accessible tenant vaults. No login probe, enumeration, cache creation or write. The server enforces visibility. |
| Cross-product question | Use one broad discovery when allowed, then scope promising leads by returned `vaultId` | Verify the returned scope. Provide titles, vaults and IDs when useful. Report material use and incomplete coverage. |
| CLI absent, MCP explicitly authorized | `search_knowledge` on the equivalent authorized connection. Omit `vaultId` only for unbound discovery. For one vault specify `vaultId` and `includeChildVaults: false`. | Keep shared tenants off. A connection default or sandbox may narrow scope. Never use MCP to escape a private lookup or an access failure. |
| Empty array | Successful search with zero matches | Rephrase within the same scope. Do not infer lost access or widen automatically. |
| Expired credentials, denied access or network trouble | 401 and 403 retain exit 3. API or transport failure generally uses 4. With `--explain`, the CLI emits bounded failure labels including `auth`, `denied`, `network` and `index` on stderr. | Reauthenticate the same identity for 401, request access for 403, check connectivity for transport errors. No account hopping. |

The agent must check authorization and sanitize terms. The CLI cannot infer intent or detect all sensitive input. Do not pass secrets, raw prompts, logs or source code. Prefer literal argv. A scoped cloud research call checks vault protection before sending terms, and a name can require a vault list. General research does not enumerate vaults. The CLI relies on server-side tenant, visibility and encrypted-content filtering for unscoped results. Hosted `ask` ignores the profile default and rejects `--research`. Use search and synthesize unless cloud Q&A is separately authorized.

## Live read-only results

On 22 December 2026, a fresh agent given the new Codex skill, an empty working directory and no vault hint chose the example above. It received ten results across three vaults in 3.96 seconds. The first two titles matched the framework in different vaults. With the installed 0.5.23 binary, the same agent selected ordinary search and found the two documents at ranks one and two in 4.05 seconds. A separate new Git checkout returned ten hits from three vaults in 4.36 seconds. A follow-up to the first source vault took 0.85 seconds and all ten hits had the requested ID.

The [24 individual measurements](research-defaults.jsonl) contain only counts, timings and title ranks. The table compares installed 0.5.23 ordinary search with the source build using `--research`, on the same profile and Node 22.23.2. Each call starts a fresh CLI. Cold means the first observed process per query and mode, warm means the median of three more calls with alternating client order. Server caches were not flushed.

| Query | 0.5.23 cold / warm | Candidate cold / warm | Results / source vaults | Matching title ranks, both modes |
| --- | ---: | ---: | ---: | --- |
| Original long query | 6.029 / 5.877 s | 5.817 / 5.735 s | 10 / 2 | None in top 10 |
| Knowz App Framework | 3.732 / 4.036 s | 3.810 / 3.955 s | 10 / 3 | 1, 2 |
| iOS | 1.471 / 1.763 s | 1.641 / 1.787 s | 10 / 4 | 1–7 |

The original was “Knowz app framework HereForever Safe Questions shared mobile architecture”. The relevance proxy uses the phrase “App Framework” or “Apps Framework” in titles and whole-word “iOS” for the control. It misses useful snippets and does not measure answer quality. The shorter query reduced candidate median latency by 31% and surfaced the framework handoff. A separate non-interleaved run measured 5.583 s before and 7.911 s after for the long query. The measurements do not establish a speedup for identical queries. Server ranking is unchanged. Prefer a distinctive product phrase first. Keep exact identifiers for follow-ups and avoid an automatic fan-out that would disclose extra terms.

To reproduce only with permission for the three named cloud queries, run `KNOWZ_AUTHORIZED_RESEARCH=1 node scripts/benchmark-research.mjs /absolute/path/to/old/knowz /absolute/path/to/candidate/knowz` from this checkout. Results contain counts, ranks and milliseconds only. Compare equivalent profiles with no default vault.

## Regression coverage

- Platform `cli/scripts/research-search.test.mjs` drives real binaries with disposable credentials and a loopback service. It covers empty and Git directories, default and explicit scopes, multiple profiles, two routed IDs, hostile extra results, zero matches, malformed and local bindings, encryption, authentication, denial and consent. `unified-search-smoke.mjs` checks zero-query-network private misses and cached reads. Hybrid, repository and unified unit tests cover identity changes, protected caches and expiry.
- Platform agent generator tests cover Claude, Codex including AGENTS.override.md, Gemini, Cursor, Antigravity and Grok. Receipt end-to-end tests verify denial and opt-in. The MCP SDK and proxy tests exercise discovery without the CLI, defaults, exact vault forwarding and sandbox conflicts. Sensitive failures use fixtures. No live credentials were expired, revoked or changed.
- Skills `scripts/research-routing.test.mjs` and `scripts/knowz-lookup.test.mjs` cover instructions and hook routing. The lifecycle validator checks actual files and helpers installed by a packed candidate into disposable Claude, Codex and Gemini homes, both fresh and upgraded from 0.21.0. Client UI activation and live hosted MCP deployment are separate release checks.

## Release and migration

1. Review platform changes against `develop`. Run CLI build, lint, contract, generator, search smoke and MCP tests plus the platform security sentinel gate. Use the existing release process for CLI 0.5.24 and `cli-v0.5.24` after approval. The source build still uses the current package version. The public `knowz-cli` repository is release output. Its README and install scripts must follow the signed release. Deploy hosted MCP through the normal development rehearsal and approved platform release. Follow the separate self-hosted publication process.
2. Verify published SKILL files, descriptor and checksums. Review plugin variants and update the CLI pins using the [release procedure](knowz-cli-release-0.5.22.md). The current skills retain verified 0.5.23 inventory and installation pins with separately reviewed guidance. Never overwrite release hashes with preview hashes. For 0.5.23 use ordinary search only in an authorized unbound workspace, or `--agent` for consented hybrid access. A profile default can narrow older results. Use a supported newer CLI for guaranteed all-accessible discovery.
3. In `knowz-skills` run `node scripts/sync-research-guidance.mjs`, update reviewed plugin digests, regenerate `node scripts/build-mcp-skills-manifest.mjs`, run surface checks and tests and use `node scripts/sync-standalone-knowz.mjs ../knowz`. Pack the standalone candidate. Run `scripts/validate-knowz-cli-release.mjs` with both verified assets and the unpacked package root, then again with `--upgrade-from` pointing at the prior package. Publish only after review and dry run via the existing standalone `v0.22.0` workflow. Refresh the Claude and Codex marketplace versions together.
4. Build the Gemini extension from the Antigravity 1.2.0 source. Review Cursor/Grok and DeepSeek 0.4.0 packages separately. Distribute the OpenBot read skill and MCP playbooks from their canonical sources. No installed caches are edited. Rerun project setup with preview to migrate untouched managed 0.5.17–0.5.23 rules. Customized rules and existing welcome notes are preserved for manual review.
5. Existing automatic live and parallel routes without hybrid settings need the new CLI for guarded research. Older binaries fail closed on that flag. Upgrade the CLI first. No profile, credentials, vault data or write permissions are migrated. Roll back via previously reviewed client packages and managed instructions, leaving protections in place. Do not reintroduce forced cloud overrides.
