# Configure and customize

## Where a setting lives

Prefer the first place that offers the setting:

1. **Web app.** Settings and the admin area. Keeps an audit trail.
2. **`knowz runtime configure`.** A local page for provider, email and media settings. Writes the private `.env` and restarts with the installed images. `knowz setup` reopens the full setup page.
3. **Environment.** `~/.knowz/selfhosted/NAME/.env` or `~/.knowz/platform/NAME/.env` (Portable). For settings no page offers. The person edits it, then runs `knowz down` and `knowz up`.
4. **Compose files.** Changes to the generated `docker-compose.yml` can be lost on upgrade.

A value set in the environment wins over one saved in the app, and the app then shows it as managed. "Saved" is not "active" until a required restart has finished.

A setting must reach the container to work. If a name is not in the compose file for that service, adding it to `.env` does nothing.

## AI provider

| `--ai` value | Editions | Runs where | Needs |
|--------------|----------|-----------|-------|
| `offline` | Both | Nowhere, AI off or a stub | Nothing |
| `openai-compatible` | Both | Any `/v1` endpoint, local or hosted | Endpoint, chat model, embedding model, often a key |
| `azure` | Both | Their Azure OpenAI resource | Endpoint, key, deployment names |
| `knowz-cloud` | Both | Knowz Cloud AI | A Knowz account. Uses metered credits |
| `ollama`, `lmstudio`, `vllm`, `openai` | Both. Self-Hosted needs a CLI newer than 0.5.36 | Shortcuts for `openai-compatible` with the address filled in | See [local-ai.md](local-ai.md) |
| `gcp` | Portable | Their Google Cloud project | Project and Application Default Credentials |
| `bedrock` | Portable | Their AWS account | Region and AWS credentials with model access |

Change keys, chat model and media models later with `knowz runtime configure`.

- Text sent to a hosted provider leaves the machine. Say so before switching from a local one.
- Give keys through the setup page, or as an environment variable for the `knowz up` command (`AZURE_OPENAI_API_KEY`, `OPENAICOMPAT__APIKEY`, `AWS_SECRET_ACCESS_KEY`). Never as a flag.
- Choose the provider before adding content. Once an install holds content, `knowz runtime configure` refuses another provider, and a new embedding model, size or endpoint needs a full re-embed (Portable) or a new install (Self-Hosted). See [local-ai.md](local-ai.md#embedding-size-is-fixed).
- One exception: a Self-Hosted install that started without AI has no embeddings yet. Take a backup, open `knowz setup`, choose the provider with the same embedding size as before (1536 unless it was changed), and confirm **Apply my changes (reconfigure)**. Then select the older notes in the web app and choose **Reprocess**. Until then only keyword search finds them.
- `knowz runtime doctor --cloud-catalog` checks a Knowz Cloud key without spending credit.

## Self-Hosted settings

Setup generates the required ones. A source install must set them by hand:

| Name | Rule |
|------|------|
| `POSTGRES_PASSWORD` | 8 characters or more |
| `JWT_SECRET` | 32 random characters or more |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Password of 12 characters or more. Used only for the first start |
| `MCP_SERVICE_KEY` | Same value for API and MCP |

These optional names work from `.env`, because the compose file passes them on:

| Name | Default | Purpose |
|------|---------|---------|
| `OPENAI_COMPAT_ENDPOINT`, `OPENAI_COMPAT_CHAT_MODEL`, `OPENAI_COMPAT_EMBEDDING_MODEL`, `OPENAI_COMPAT_APIKEY` | empty | OpenAI-compatible provider |
| `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_APIKEY`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_EMBEDDING` | empty | Azure OpenAI. In `.env` the key name has no underscore between `API` and `KEY` |
| `EMBEDDING_DIMENSIONS` | `1536` | Must equal the embedding model's size |
| `KNOWZ_AI_DISABLED` | `false` | Turns all AI off |
| `ALLOWED_HOSTS` | local names | Host names clients may use for the API and MCP |
| `KNOWZ_BIND_ADDRESS` | `127.0.0.1` | Interface the ports listen on |
| `PORTABLE_LOCAL_AI_ENABLED`, `PORTABLE_LOCAL_AI_ADDRESS` | off | Local AI drafts for unlocked encrypted documents |

These names work from `.env` only in newer versions: a CLI newer than 0.5.36 for an install made with `knowz up`, a source newer than 0.21.0 for a source install. Older compose files ignore them. Look for the name in the install's `docker-compose.yml` first:

| Name | Default | Purpose |
|------|---------|---------|
| `ALLOWED_ORIGIN` | local web address | Web origin that may call the API directly: scheme, host and port, no path |
| `RATE_LIMITING_ENABLED` | `true` | Request limits. Leave on |
| `ENABLE_SWAGGER` | `false` | API explorer, for local debugging. A 0.21.0 source install reads it already |
| `AZURE_AI_VISION_ENDPOINT`, `AZURE_AI_VISION_APIKEY` | empty | Image analysis with their Azure resource |
| `AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT`, `AZURE_DOCUMENT_INTELLIGENCE_APIKEY` | empty | PDF and Office extraction with their Azure resource |
| `STORAGE_PROVIDER`, `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_STORAGE_CONTAINER` | `LocalFileSystem` | Source install only. `AzureBlob` keeps files in their Azure storage. Any other value, or no connection string, means local files. Existing files are not moved |

These are container settings. They have no `.env` name, so a source install adds them under `environment:` of the `api` service, in `docker-compose.override.yml`. An install made with `knowz up` rewrites its compose file, so it has no lasting place for them. If they are needed, use a source install:

| Container setting | Default | Purpose |
|-------------------|---------|---------|
| `SelfHosted__AllowedOrigins__1` | none | A second web origin that may call the API directly |
| `SelfHosted__JwtExpirationMinutes` | `1440` | Length of a sign-in |
| `FileCleanup__Mode` | `PromptUser` | `AutoCleanup` deletes detached files at once, with no undo |
| `Sync__AllowedPlatformHosts__0` | Knowz Cloud only | Other instances this one may sync with |

A 0.21.0 source install can set request limits and storage the same way: `SelfHosted__RateLimiting__Enabled`, and `Storage__Provider` set to `AzureBlob` with `Storage__Azure__ConnectionString`. Without the connection string files stay local, with no error. For the full list of container settings see [CONFIGURATION.md](https://github.com/knowz-io/knowz-selfhosted-source/blob/main/docs/CONFIGURATION.md).

## Speech scaling

For Portable, check that the installed instance settings include **Speech scaling** or that its worker Compose file maps `SpeakerRecognition__SpeechEngine__MaxConcurrentJobs`. Older releases and the separate Self-Hosted edition may lack these controls. Cloud tenants cannot change instance capacity.

1. Measure queue wait separately from recognition and speaker processing. Compare the same mix of recordings before and after. Check CPU throttling, free memory and worker restarts. Never print transcript text, file names or the full environment.
2. In instance settings choose **Auto** (default) and a maximum of **4 per worker** (default, range 1–16). **Serial** limits each worker to one. Actual concurrency also depends on CPU, memory and the queue budget. A second replica has its own limit. Avoid raising the cap on a saturated machine.
3. For host-managed settings use `SpeakerRecognition__SpeechEngine__Scaling=Auto` and `SpeakerRecognition__SpeechEngine__MaxConcurrentJobs=4` in the selected Portable environment. Leave these unset for web control. If the worker still has two CPUs and 3 GiB, expect one local recording. On a machine with spare resources, an example budget for four local jobs is `KNOWZ_WORKER_CPU_LIMIT=8`, `KNOWZ_WORKER_MEM_LIMIT=12g` and `KNOWZ_WORKER_MAX_CONCURRENCY=6` (two slots reserved for light jobs). Leave room for the rest of the stack.
4. Keep previous values. Announce the target and interruption, drain running recordings, then restart the API and workers through the install's normal lifecycle. Recreate containers for environment changes. Check health and pending settings, then time a small approved batch. Restore prior limits if other jobs slow down or memory pressure rises.

## Portable settings

| Group | Names |
|-------|-------|
| Provider per task | `KNOWZ__CLOUDPROVIDER`, or `KNOWZ__CLOUDPROVIDER__AI`, `__DOCINTELLIGENCE`, `__VISION`, `__TRANSCRIPTION`: `Azure`, `Gcp`, `OpenAiCompat` or `None` |
| OpenAI-compatible | `OPENAICOMPAT__ENDPOINT`, `OPENAICOMPAT__CHATMODEL`, `OPENAICOMPAT__EMBEDDINGMODEL`, `OPENAICOMPAT__EMBEDDINGDIMENSIONS`, `OPENAICOMPAT__APIKEY` |
| Media models | `OPENAICOMPAT__VISION__MODEL`, `OPENAICOMPAT__DOCINTEL__MODEL`, `OPENAICOMPAT__TRANSCRIPTION__MODEL` |
| Storage | `STORAGE_PROVIDER`, or `--storage minio` and `--storage filesystem` at install |
| Limits | `KNOWZ_API_MEM_LIMIT`, `KNOWZ_WORKER_MEM_LIMIT` (both `3g`), `KNOWZ_WORKER_MAX_CONCURRENCY` (`4`) |
| Accounts | `REQUIRE_EMAIL_VERIFICATION` |
| Cost display | `OPENAICOMPAT_PRICE_INPUT_PER_1M`, `OPENAICOMPAT_PRICE_OUTPUT_PER_1M` |
| Address | `BIND_ADDRESS`, `PUBLIC_API_URL`, `PUBLIC_WEB_ORIGIN`, `PUBLIC_MCP_URL` |

**Email.** Off by default, so new accounts are active at once and no reset mail is sent. Set SMTP in `knowz runtime configure`. When mail works, new accounts must verify their address.

**Text messages and GitHub App** settings are on the same page.

**Moderation** runs on the chosen AI model. A small local model catches less than a large one.

## Public address and TLS

Ports listen only on this computer. To serve other people:

1. Put a reverse proxy with HTTPS in front. Forward web, API and MCP. Allow server-sent events and WebSockets, long timeouts and the upload size you need.
2. Keep the database, cache and object storage private.
3. Tell Knowz its addresses.
   - Self-Hosted: the web container forwards `/api/` itself, so browsers need only the web address. If clients reach the API or MCP by their own host names, list them in `ALLOWED_HOSTS`, separated by semicolons, and keep `localhost`, `api` and `mcp` in the list.
   - Portable: give the three public addresses.

```sh
knowz up --edition portable --public-web-origin WEB_URL --public-api-url API_URL --public-mcp-url MCP_URL
```

4. Before opening it: permanent administrator password, rate limits on, API explorer off, and a tested backup.

Bind to a network address only when the proxy runs on another host, and restrict it with a firewall.

## Users and access

Self-Hosted roles:

| Role | Can |
|------|-----|
| User | Use the vaults they were given |
| Admin | Manage users and settings of one tenant |
| SuperAdmin | Manage every tenant and the installation |

| Task | Self-Hosted | Portable |
|------|-------------|----------|
| Users | `/admin/users` | `/settings/users` |
| Tenants | `/admin/tenants` | `/superadmin` |
| Vault access | On the user's page in `/admin/users` | On the vault |
| SSO | `/admin/sso` (Microsoft Entra ID) | `/settings/security` and `/superadmin` |
| Audit log | `/admin/audit-logs` | `/settings/audit` |
| API keys | `/settings?tab=api-keys` | `/settings/api-keys` |
| Provider and instance settings | `/admin/settings` | `/settings/instance` |
| Sync with other instances | `/sync` | `/settings/federation` |

Give the lowest role that works. A changed role can sign that person out. An API key has the full rights of its owner, so make a separate user for an automation.

Scripts can use the admin API, see [platform-specs.md](platform-specs.md#admin-api). Creating or deleting users, resetting a password and changing access need a yes for the exact people involved.

## Customize

| Want | How |
|------|-----|
| Colors, logo, theme | Portable: `/settings/appearance`. Self-Hosted: change the web source and rebuild |
| Prompts for summaries and chat | Portable: `/settings/ai-prompts` |
| Turn features on or off | Portable: `/superadmin`, flags |
| Different behavior in code | Self-Hosted only: the public source, see [setup.md](setup.md#build-from-source-self-hosted) |
| Own clients and automations | The REST API, MCP, or the CLI with `--json` |
| Own image registry | Portable: `KNOWZ_REGISTRY` |
