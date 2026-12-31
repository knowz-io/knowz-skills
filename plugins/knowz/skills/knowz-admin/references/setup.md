# Set up Knowz

## Choose an edition

| | Self-Hosted | Portable |
|---|---|---|
| Cost | Free, Apache-2.0 | Needs a Knowz account with a Standard or higher plan, an eligible trial or a license grant |
| Account | None | Linked once with `knowz activate` or during setup |
| Contents | Web, API, MCP, PostgreSQL. Notes, files, search, chat, users | The full platform, with a worker, richer media processing, engagement and federation |
| Without an AI provider | Capture, files and keyword search work. Chat explains that AI is off | Runs a stub that proves the plumbing. Not for real use |
| Memory | Light. A local model needs its own | 8 GB for the container engine, 12 to 16 GB preferred |
| Disk | A few GB | About 15 GiB |

If they only want to use Knowz and not run it, Knowz Cloud at https://app.knowz.io needs no install.

## Before you start

```sh
node --version                # 22 or later
docker info                   # the engine must be running
docker compose version        # 2.20 or later
```

Install the CLI as `@knowzai/cli`. The unscoped npm name `knowz` is a different package.

```sh
npm i -g @knowzai/cli
knowz --version
```

Installers that do not need Node are at https://github.com/knowz-io/knowz-cli/releases. They are unsigned previews, so check the published checksum.

On Windows use Docker Desktop with the WSL 2 engine and run the commands in PowerShell.

## Install

Interactive setup in the browser is the default and the best choice for a first install:

```sh
knowz setup                          # Self-Hosted by default
knowz setup --edition portable
```

It opens a page on this computer only. The page checks Docker, then walks through edition, AI provider, services, ports, administrator and review. `knowz up` in a terminal opens the same page. `knowz up --no-ui` uses the text wizard.

In a CLI newer than 0.5.36 the AI step shows three choices: Knowz Cloud AI (metered, sends AI content to Knowz), On this computer, and Not now. Other providers are under **Use my own provider**. It installs the latest production release unless another version is chosen.

Without a terminal, for example in a script, `knowz up` installs Self-Hosted unless `--edition` is given:

```sh
knowz up --edition selfhosted --provider offline --no-open --no-ui -y
```

`--provider offline` starts without AI. If the person plans to use AI, choose the provider now, before adding content: changing it later is limited, see [configuration.md](configuration.md#ai-provider).

### Portable only

1. Setup asks the person to sign in or create a Knowz account. To approve in a browser instead, use the code at https://app.knowz.io/link. A free account alone does not unlock the images.
2. Images come through `pull.knowz.io`. No GitHub token is needed.
3. Linking an install (`knowz activate`) and authorizing Knowz Cloud AI (`knowz activate --scope cloud-ai`) are separate steps.
4. If no browser opens, the device code may be inside the collapsed setup log on the page.

### A second install or busy ports

Defaults are web 3000, API 5000, MCP 3001 and public site 3002. macOS AirPlay Receiver often holds port 5000.

```sh
knowz up --name notes --api-port 15000 --web-port 13000 --mcp-port 13001
```

Use the same `--name notes` in every later command. Each install has its own containers, volumes, folder and CLI profile (`local`, or `local-notes`).

## First sign-in

**Self-Hosted.** The user name is `admin`. If the password was left blank, setup shows a temporary one once, and the person changes it at first sign-in. If they missed it, the first password is `ADMIN_PASSWORD` in `~/.knowz/selfhosted/NAME/.env`. They open that file themselves. After a password change that value is out of date, and editing the file does not reset the account.

**Portable.** Sign in with the owner email chosen in setup. A generated password is stored as `ADMIN_PASSWORD` in `~/.knowz/platform/NAME/.env`. The separate `/superadmin` area uses `SUPERADMIN_PASSPHRASE` from the same file. This local sign-in is not the Knowz account used for licensing.

**CLI.** The setup page can connect it. In a terminal the person runs this and types the password at the hidden prompt:

```sh
knowz login --self-hosted --username admin --api-url http://localhost:5000 --profile local
```

"Finish signing in" on the setup page means the services started and only the CLI sign-in is missing. Do not reinstall.

## Check that it works

```sh
knowz runtime status
knowz whoami --profile local
```

Then in the web app: create a vault, add a note, and search for a phrase from it. If an AI provider is set, ask a question whose answer is in the note and open the citation.

Service addresses:

| Service | Address |
|---------|---------|
| Web | http://localhost:3000 |
| API | http://localhost:5000 |
| MCP | http://localhost:3001/mcp |
| Health | `/healthz` on Self-Hosted, `/health/ready` on Portable |

All ports listen on this computer only. To reach Knowz from other devices see [configuration.md](configuration.md#public-address-and-tls).

## Connect an AI client

The web app shows the address and the steps for each client: `/settings?tab=mcp` on Self-Hosted, `/settings/mcp` on Portable. The person follows them there and creates the key there (Self-Hosted keys start with `ksh_`). A key works only on the instance that made it: a Knowz Cloud key does not open a local install. The Knowz MCP server that comes with this plugin is Knowz Cloud, not the local install.

## Build from source (Self-Hosted)

For changing the code. The source is public:

```sh
git clone https://github.com/knowz-io/knowz-selfhosted-source.git
cd knowz-selfhosted-source
cp .env.example .env       # then set every required value, none has a default
docker compose up -d
```

Required values are in [configuration.md](configuration.md#self-hosted-settings). After changing code run `docker compose up --build -d`. An install made this way is managed with `docker compose`, not with `knowz runtime`.
