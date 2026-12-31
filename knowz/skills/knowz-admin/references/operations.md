# Run and maintain an install

Every command here takes `--name NAME` for a named install and `--edition selfhosted|portable` when both editions share a name. `--json` gives stable output.

## Everyday commands

| Goal | Command | Effect |
|------|---------|--------|
| Is it healthy? | `knowz runtime status` | Reads container health, installed and running versions |
| What is wrong? | `knowz runtime doctor` | Adds engine, version and provider checks |
| Recent logs | `knowz runtime logs --tail 100` | Prints redacted logs |
| Start or reconnect | `knowz up` | Starts the existing install and keeps its settings |
| Stop | `knowz down` | Stops containers. Data and credentials stay |
| Change settings | `knowz runtime configure` | Opens a local page, then restarts with the installed images |
| Upgrade | `knowz upgrade`, or `knowz runtime upgrade --version X.Y.Z` up to CLI 0.5.36 | Keeps data. See [Upgrade](#upgrade) |
| Remove | `knowz runtime destroy` | **Deletes the install and its data volumes** |

`knowz doctor` without `runtime` checks only the CLI's own local index. It says nothing about the running platform.

## Backup

A backup is always encrypted. It holds the database, files and protection keys. Without the passphrase it cannot be opened, and Knowz cannot recover it.

```sh
mkdir -p ~/knowz-backups                 # an existing folder; otherwise the path becomes the file name
knowz backup --out ~/knowz-backups
```

The person types the passphrase at the hidden prompt. Without a terminal and without `KNOWZ_BACKUP_PASSPHRASE` the command stops with exit code 3, and its hint to run `knowz login` does not help. For a scheduled job, `KNOWZ_BACKUP_PASSPHRASE` comes from their secret store. Tell them to keep the passphrase away from the archive and to keep a copy of the archive on another machine.

A backup nobody has restored is unproven. Offer a test restore under a new name.

## Restore

The target must be stopped. The safest restore goes to a new name and leaves the original alone:

```sh
knowz restore ARCHIVE.tar.gz.enc --name restored            # Portable: add --clone
knowz up --edition selfhosted --name restored --api-port 15000 --web-port 13000 --mcp-port 13001
```

The restored copy stays stopped until `knowz up`. It keeps the original's ports, so give it others while the original runs. The passphrase is asked for again.

| Case | Flag |
|------|------|
| Replace an existing install with the archive | `--replace-installation` (**overwrites the target**) |
| Portable: make a separate copy with its own identity and license seat | `--clone` |

An archive restores only into the edition it came from. To move content between editions or to Knowz Cloud, use `knowz export`, `knowz import` or `knowz transfer`. These need a personal key and check the destination before writing:

```sh
knowz export --profile local --out notes.zip
knowz import notes.zip --profile local-notes --strategy skip
knowz transfer --from local --to local-notes
```

`skip` never changes items that already exist. `overwrite` and `merge` do.

## Upgrade

The CLI and the platform have separate versions, and nothing upgrades by itself. Update the CLI first with `npm i -g @knowzai/cli`, then look at `knowz --version`.

### CLI newer than 0.5.36

```sh
knowz upgrade --check                    # installed, latest approved and what is new. Changes nothing
knowz upgrade                            # asks, backs up, upgrades and checks health
```

- Without a terminal it changes nothing unless `--yes` is added. `--version X.Y.Z` picks one release, `--name` one install.
- The backup goes to the `backups` folder in `~/.knowz`. It is locked with `KNOWZ_BACKUP_PASSPHRASE`, or else with a passphrase the CLI writes to a private file beside it. Ask the person to keep a copy of both on another machine. Do not open or print that file.
- Use `--no-backup` only when the person asks for it.
- `knowz runtime upgrade --version X.Y.Z` in a script skips the questions **and the backup**. Run `knowz backup` first.
- If it stops before the new version starts, the old settings are put back. If the new version started but did not become ready, `knowz runtime doctor` shows why, and `knowz upgrade` offers to finish that same version.

`knowz status` and the menu mention available updates. `KNOWZ_NO_UPDATE_CHECK=1` turns that off.

### CLI 0.5.36 and older

1. Find a version. Self-Hosted: the tags at https://github.com/knowz-io/knowz-selfhosted-source/tags. Portable: https://api.knowz.io/api/v1/platform-releases.
2. `knowz backup --out ~/knowz-backups`
3. `knowz runtime upgrade --version X.Y.Z`

### Either way

Read the release notes for every version in between. Self-Hosted notes are in `docs/UPGRADE_NOTES.md` in the public source. Afterwards run `knowz runtime status`, then sign in, search and open a known file.

Database changes run at startup, and no failed upgrade rolls **the database** back. Never start an older version on a database a newer one has touched: restore the backup under a new name instead.

## Remove

```sh
knowz down                               # stop, keep everything
knowz runtime destroy --name NAME        # delete this install and its data
```

`--purge-profile` also removes its CLI profile. Without a terminal the command refuses to run unless `--yes` is given. That refusal is a safeguard, not an error to work around. Before destroying, show the name, the edition and the data folder from `knowz runtime status --json`, ask about a backup, and wait for a clear yes. Never delete Docker volumes by hand or run `docker system prune --volumes` to fix a problem.

## Common failures

| Symptom | Likely cause | What to do |
|---------|--------------|------------|
| `RUNTIME_ABSENT` (exit 2) | Wrong name, edition or config folder | Ask for the name. Look at folder names in `~/.knowz/selfhosted` and `~/.knowz/platform` |
| `Last attempt: failed; no verified installation` | The first start did not finish, often an image download | Read the message above it, fix the cause, run the same command again |
| Cannot reach the Docker engine | Docker is not running | Start Docker, then `knowz up` |
| Port in use | Another app, or AirPlay Receiver on 5000 | Choose other ports, see [setup.md](setup.md#a-second-install-or-busy-ports) |
| Container exits with code 137 | Out of memory | Give Docker more memory, stop other stacks, lower `KNOWZ_WORKER_MAX_CONCURRENCY`, or raise `KNOWZ_WORKER_MEM_LIMIT` |
| `LICENSE_REQUIRED` or `ACTIVATION_REQUIRED` | Portable is not linked, or the account has no plan, trial or grant | The person runs `knowz activate`, then checks the plan in the web account |
| `REGISTRY_AUTH_UNREACHABLE` or `REGISTRY_NOT_OCI` | Network, proxy or a wrong registry address | Check access to `pull.knowz.io` and any `KNOWZ_REGISTRY` value |
| macOS: sign-in to the registry times out | Docker is waiting on a Keychain prompt | Answer the prompt and retry |
| Exit code 3 from the CLI | Signed out, or a key from another instance | The person signs in to that profile. Check `apiUrl` in `knowz status --json` |
| Chat says AI is off | No provider, or `KNOWZ_AI_DISABLED=true` | [configuration.md](configuration.md#ai-provider) |
| API stops at start with a dimension error | Embedding size differs from the stored one | Put the old model and size back. To change it on purpose see [local-ai.md](local-ai.md#embedding-size-is-fixed) |
| A local model works in its own app but not in Knowz | The endpoint uses `127.0.0.1` | Use `host.docker.internal`, see [local-ai.md](local-ai.md#connect) |
| An upload stays failed after the model recovers | The item is not always retried by itself | Portable: Retry on the item. Self-Hosted: Reprocess on the item, or select several in the list |
| Browser shows a connection error on a healthy install | The browser saved another server address | Reset the connection on the sign-in page |
| Web works but MCP answers 401 | Wrong key type or instance | Create a key in this instance under Settings, API Keys |
| 400 from the API or MCP on a custom domain | Host name not allowed | [configuration.md](configuration.md#public-address-and-tls) |

If nothing matches, collect the details in [bug-reports.md](bug-reports.md#collect).
