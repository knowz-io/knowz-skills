# CLI reference for administrators

Checked against `@knowzai/cli` 0.5.35. The `knowz-cli` skill holds the full command list for daily knowledge work. On any difference trust `knowz COMMAND --help`.

```sh
knowz --help
knowz capabilities --local --json      # every installed command, works offline
```

## Global flags

| Flag | Meaning |
|------|---------|
| `--json` | Machine-readable output. Use it in scripts and when you read a result |
| `--profile NAME` | Use this profile for one command |
| `--api-url URL` | Use this address for one command |
| `--vault ID` | Vault for one command |
| `-v`, `--verbose` | More detail |

## Instance commands

All take `--name` and `--config-dir`. All but `up` with no install yet accept `--edition selfhosted|portable`.

| Command | Main flags | Level |
|---------|-----------|-------|
| `knowz setup` | `--version`, `--api-port`, `--web-port`, `--mcp-port`, `--public-site-port`, `--with-mcp`, `--with-public-site`, `--open` | Change |
| `knowz up` | See below | Change |
| `knowz down` | | Change |
| `knowz runtime status` | | Read |
| `knowz runtime doctor` | `--cloud-catalog` | Read |
| `knowz runtime logs` | `--tail` | Read |
| `knowz runtime configure` | `--console-port`, `--open`, `--reembed` | Change |
| `knowz upgrade` (newer than CLI 0.5.36) | `--check`, `--version`, `--yes`, `--no-backup` | Change. Read with `--check` |
| `knowz runtime upgrade` | `--version` (required up to CLI 0.5.36) | Change |
| `knowz runtime destroy` | `--yes`, `--purge-profile` | **Destroy** |
| `knowz backup [PATH]` | `--out` | Change |
| `knowz restore ARCHIVE` | `--replace-installation`, `--clone`, `--yes` | Change, or **Destroy** with `--replace-installation` |
| `knowz activate` | `--scope install`, `--scope cloud-ai`, `--store identity`, `--store env`, `--paste`, `--open`, `--restart` | Change, the person approves |

`knowz platform up`, `status`, `logs`, `doctor`, `down`, `upgrade` and `destroy` are the older names for Portable only. Prefer the ones above.

Turn a switch off with `--no-`, for example `--no-open` or `--no-ui`.

### `knowz up` flags

| Group | Flags |
|-------|-------|
| Install | `--edition`, `--name`, `--config-dir`, `--version`, `--storage minio`, `--storage filesystem` |
| How it runs | `--ui`, `--open`, `--yes`, `--reconfigure`, `--validate`, `--seed-demo` |
| Images | `--pull`, `--preloaded`, `--build` |
| Ports and services | `--api-port`, `--web-port`, `--mcp-port`, `--public-site-port`, `--with-mcp`, `--with-public-site` |
| Public address | `--public-api-url`, `--public-web-origin`, `--public-mcp-url` |
| AI | `--ai`, `--provider`, `--offline`, `--embedding-dimensions`, `--reembed` |
| Per task (Portable) | `--ai-provider`, `--doc-intelligence-provider`, `--vision-provider`, `--transcription-provider` |
| OpenAI-compatible | `--openai-endpoint`, `--openai-chat-model`, `--openai-embedding-model` |
| Azure | `--azure-endpoint`, `--azure-embedding-model`, `--azure-docintel-endpoint`, `--azure-vision-endpoint` |
| Google | `--gcp-project`, `--gcp-region`, `--gcp-adc-path`, `--gcp-chat-model`, `--gcp-embedding-model` |
| Bedrock | `--bedrock-region`, `--bedrock-chat-model`, `--bedrock-embedding-model`, `--bedrock-transcription-model` |

Self-Hosted refuses the public address flags, the per-task flags, Google and Bedrock, `--storage minio`, `--seed-demo`, `--with-public-site`, `--build` and `--preloaded`.

Key flags exist too, but they leave the key in the shell history. Use the setup page or an environment variable.

## Move data

| Command | Does |
|---------|------|
| `knowz export` | Writes a package. `--mode full` includes files, `--mode light` is JSON, `--scope vault` limits it |
| `knowz import FILE` | `--validate-only` checks first. `--strategy skip`, `overwrite` or `merge` |
| `knowz transfer --from A --to B` | Export, check and import between two profiles |

A backup is for restoring the same edition. An export is for moving content.

## Sign-in and profiles

| Command | Use |
|---------|-----|
| `knowz status --json` | Active profile and address, offline |
| `knowz auth status --json` | Is a credential stored? |
| `knowz whoami` | Does the server accept it? |
| `knowz profile list` | Profiles on this computer |
| `knowz config list` | Settings. A stored database password is hidden in the output |

`login`, `logout`, `profile use` and `config set` change shared state. The person runs them.

A profile is an address and a credential, not a limit on access. Name the vault when you write.

## More for operators

Look these up with `--help` before use:

| Commands | For |
|----------|-----|
| `knowz peer`, `knowz sync` | Linking instances and synchronizing vaults |
| `knowz cmek` | Customer-managed encryption keys. Losing the key loses the data |
| `knowz pg` | A local PostgreSQL for the CLI's own index |
| `knowz node` | Enrolling a machine in a managed fleet, with a token from its administrator |
| `knowz issue` (CLI 0.5.39 and newer) | Reporting a problem or an idea to Knowz and following the answers. See [bug-reports.md](bug-reports.md#send) |
| `knowz web`, `knowz tui` | The CLI's own local dashboard and terminal browser |

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | Done |
| 1 | Failed |
| 2 | Wrong usage, unknown command, or no such install |
| 3 | Not signed in, or a passphrase is needed |
| 4 | Server error or unreachable |
| 5 | Not found |

## Which setting wins

- **Address:** `--api-url`, then the profile, then `KNOWZ_API_URL`, then `https://api.knowz.io`.
- **Profile:** `--profile`, then `KNOWZ_PROFILE`, then the active one, then `prod`.
- **Folder:** `--config-dir`, then `KNOWZ_CONFIG_DIR`, then `~/.knowz`.

## Files

| Path in `~/.knowz` | Holds |
|--------------------|-------|
| `config.json` | Profiles and addresses. No API keys |
| `credentials.enc` | Encrypted credentials, unless the system keychain is used |
| `selfhosted/NAME/` | A Self-Hosted install: compose file, private `.env`, state |
| `platform/NAME/` | A Portable install, the same |
| `local/` | The CLI's own index. Not the platform's data |

Deleting an install folder does not delete its Docker volumes, and makes them harder to manage.

## Environment variables

| Name | Use |
|------|-----|
| `KNOWZ_CONFIG_DIR`, `KNOWZ_PROFILE`, `KNOWZ_API_URL` | Folder, profile, fallback address |
| `KNOWZ_BACKUP_PASSPHRASE` | Backup and restore without a prompt |
| `KNOWZ_KEYRING_PASSPHRASE` | Unlocks the credential file on a computer without a keychain |
| `KNOWZ_REGISTRY` | Own image registry (Portable) |
| `KNOWZ_LOG_LEVEL` | CLI logging |
