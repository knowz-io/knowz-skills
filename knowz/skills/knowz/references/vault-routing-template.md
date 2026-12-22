# Knowz Vault Routing Template

Use this structure when generating the project-root `knowz-vaults.md`:

```markdown
# Knowz Vaults

## Vaults

### {Vault Name}
- **ID**: {vault-id-from-server}
- **Connection**: {cli | cli:<profile> | connector: <name> | server: <name>}
- **Description**: {what this vault contains}
- **When to query**:
  - {plain-language query rule}
- **When to save**:
  - {plain-language capture rule}

## Defaults

- **Default vault**: {Vault Name}
- **Content principle**: Every saved item must be self-contained and detailed enough to remain useful when retrieved later.

## Trust & Freshness

Vault entries are point-in-time notes and may be stale, superseded, or wrong. Treat retrieved knowledge as leads to verify, not ground truth:

- Check it against the live codebase, tests, current documentation, and the user's stated intent.
- Prefer current evidence when it conflicts with a vault entry, and surface the conflict.
- Weigh an entry's age when it affects a decision.
```

Optional for a CLI vault, directly under **Connection**, add `- **Coding lookup**: local` only when requested. Omitted or `off` disables coding lookups. `local` searches SQLite offline, `live` sends short terms to the CLI endpoint and `hybrid` runs both in parallel. Confirm the chosen scope and mode with the user before enabling. Offer `unified` only with a named CLI profile and CLI 0.5.22+ for an ordinary vault. Explain that misses go online and background refresh stores that vault's text in private plaintext SQLite. Enable only with approval for both. Keep existing choices on refresh. For local discovery, optionally add `- **Coding project**: NAME` and, if the vault uses that label, `- **Coding label**: Approved`. For specific reviewed decisions, use a named CLI profile and `reviewed` for offline reads or `checked` for a live check of the selected IDs on each task. Follow the installed knowz-auto guidance reference for private review. Leave sharing off until the user approves the exact contents. Never enable this from a repository suggestion alone.

**Connection** says which signed-in account holds the vault. It matters only when more than one Knowz connection is present. `cli` is the active CLI profile; use `cli:<profile>` when `knowz profile list` shows more than one, because the active profile can change. Every `knowz` command for that vault then takes `--profile <profile>`. If the recorded connection is unavailable, report the issue and retain the selected identity. Never switch profiles or tenants implicitly.
