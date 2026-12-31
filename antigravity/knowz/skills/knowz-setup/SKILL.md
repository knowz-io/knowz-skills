---
name: knowz-setup
description: Check the Knowz connection and optionally configure vault-scoped project guidance or reminders in Gemini CLI or Antigravity.
---

# Set up Knowz for this project

Default to Search even for questions. Use `search_knowledge` or CLI Search with a few safe terms, open only the best hits if needed, then answer and cite them yourself. Reserve Ask or Chat for authorized server-side synthesis when explicitly requested or when compiling and summarizing many sources would save substantial context or round trips. Skip duplicate calls. Never automatically escalate a miss to Ask or run Ask once per vault.

For authorized research, honor explicit scope, trusted project routing, agent consent, privacy, encryption and offline settings. Never switch identities or bypass a private miss or denial. Use concise, non-sensitive terms only. Never send credentials, code or private prompts. Without a binding, use `search_knowledge` directly without `vaultId` on the authorized connection. A missing binding is not a connection failure. Keep shared tenants off. For one vault pass `vaultId` and `includeChildVaults: false`. Parallelize independent approved routes, then focus on source vaults. Verify important claims against current code and docs. Report material sources, scope and gaps. Distinguish zero hits from expired authentication, denied access, connectivity errors or a missing local index. Research never grants write access.

Use the Knowz MCP tools bundled with this plugin (server `mcp`; use `list_vaults`). If sign-in is needed, use the client's own browser sign-in. Never ask for a key in chat. Check the selected vault with a read-only search before continuing. Preserve the user's current routing and confirmation settings. A local skill and a server playbook must never perform the same write twice.

### Optional project memory

After testing the connection, offer **Skip**, **Project guidance**, or **Guidance with verification reminders**. Honor an existing choice. Skip leaves the project unchanged. MCP-only users can keep their connection. This optional feature needs Knowz CLI 0.5.17 or later. Check `knowz repo agents --help` before using it.

- In a trusted project root, offer the interactive `knowz repo agents` wizard. For unattended setup, check `knowz repo status --json` and `knowz vault list --json` on the selected profile. Confirm the exact destination ID matches the chosen project vault. Stop on mismatches. Never substitute another tenant.
- Select the user's clients from `claude,codex,gemini,antigravity,grok,cursor`. Grok Build terminal uses explicit verification. Cursor / Grok Build Agents Window supports follow-ups. Preview `knowz repo setup --vault ID --agents CLIENTS --participation guide --dry-run`. Substitute `verify` only for requested reminders. Show the files and get permission before applying without the preview flag. Leave telemetry and client trust unchanged.
- When setting up Codex or Claude Code project guidance, offer the optional parallel reporting section from `knowz-session` for `AGENTS.md` (Codex) and `CLAUDE.md` (Claude Code). Offer only for selected clients and honor a prior choice. Show which files would change. Apply when requested, preserving existing instructions. Installing guidance grants no reporting permission and starts no hook.
- Ask the user to review client permissions and reopen the project. Check `knowz repo agents doctor`. Report which files are configured separately from whether a hook ran. Test retrieval using `knowz repo agents search "topic" --json`, passing `--receipt KEY` if supplied by a hook. Do not upload prompts or create a test note.
- For an authorized update, follow the normal save and duplicate checks. Run `knowz repo agents verify ITEM_ID --receipt KEY --contains "non-sensitive phrase from this update"`. Report the verified ID or pending state. Preview removal with `knowz repo agents remove --agents CLIENTS --dry-run`.
