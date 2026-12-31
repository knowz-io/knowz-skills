# Platform specifications

Checked against Self-Hosted 0.21.0 and the Portable kit in CLI 0.5.35 (platform 0.50.392). For another version, read the running install.

## Editions

| | Knowz Cloud | Portable | Self-Hosted |
|---|---|---|---|
| Run by | Knowz | You | You |
| Code | Private | Private images, licensed | Public, Apache-2.0 |
| Web | https://app.knowz.io | http://localhost:3000 | http://localhost:3000 |
| API | https://api.knowz.io | http://localhost:5000 | http://localhost:5000 |
| MCP | https://mcp.knowz.io/mcp | http://localhost:3001/mcp | http://localhost:3001/mcp |
| Personal key prefix | `ukz_` | `ukz_` | `ksh_` |

Self-Hosted is a separate, smaller codebase. A feature seen in Knowz Cloud may be missing there.

## Self-Hosted

```text
browser ── web (React, nginx) ── /api/ ── api (.NET 10) ── db (PostgreSQL 16 + pgvector)
AI client ── mcp ────────────────────────┘    ├── files volume
                                              └── AI provider (optional)
```

| Service | Image | Inside | On this computer |
|---------|-------|--------|------------------|
| `web` | `ghcr.io/knowz-io/knowz-selfhosted-web` | 8080 | 3000 |
| `api` | `ghcr.io/knowz-io/knowz-selfhosted-api` | 8080 | 5000 |
| `mcp` | `ghcr.io/knowz-io/knowz-selfhosted-mcp` | 8080 | 3001 |
| `db` | `pgvector/pgvector:pg16` | 5432 | not published |

- Images run on amd64 and arm64.
- One database, `knowz_selfhosted`. The API runs migrations at start.
- Processing runs inside the API. There is no separate worker or queue service.
- Volumes: `knowz-db-data`, `knowz-file-storage`, `knowz-protected-keys`. All three are needed to recover: without the keys volume, stored secrets cannot be read.
- Search: keyword always, meaning-based when an embedding model is set.
- Uploads up to 500 MB through the web container.

## Portable

| Service | Job | Default memory limit |
|---------|-----|----------------------|
| `api` | REST API, sign-in, live updates | 3 GB |
| `worker` | Text extraction, summaries, embeddings, media, code sync | 3 GB |
| `web` | Web app | 128 MB |
| `mcp` | MCP server (optional) | 512 MB |
| `public-site` | Public pages (optional) | 128 MB |
| `postgres` | Data, vectors and the job queue | 1 GB |
| `redis` | Cache and live events | 256 MB |
| `minio` | Files, unless storage is `filesystem` | 512 MB |

- The API saves jobs in PostgreSQL. The worker picks them up and reports progress through Redis.
- Two databases on one server: accounts and tenants in one, knowledge in the other.
- Volumes: `knowz-portable-pgdata`, `knowz-portable-miniodata` or `knowz-portable-objectsdata`, `knowz-portable-identity`, `knowz-portable-runtime-settings`, `knowz-portable-dpkeys`.
- Health: `/health/ready`, and `/health/anydoc` for document conversion.
- API description: `/swagger` and `/swagger/v1/swagger.json` on the API port.
- PostgreSQL, storage and Redis can be moved to managed services.
- There is no rollback command. Recovery is a restore from backup.

What works out of the box and what needs settings is listed per capability in `runtime-contract.json`, shipped with the CLI:

```sh
cat "$(npm root -g)/@knowzai/cli/assets/portable/runtime-contract.json"
```

| Status there | Meaning |
|--------------|---------|
| `full` | Works |
| `config-gated` | Needs a setting or credentials, for example text messages, face recognition or mailbox intake |
| `degraded` | Works in a reduced way |

### License

Linking stores an install identity in `knowz-portable-identity`. The API and worker check the plan with the Knowz licensing service and keep working offline for a limited time. An install that is not linked runs on the Free plan. An environment setting cannot raise the plan. A `--clone` restore is a new install and takes a new seat.

## What leaves the machine

| When | What | Where |
|------|------|-------|
| Hosted AI provider chosen | Prompts and content being processed | That provider |
| Knowz Cloud AI | The same, metered | Knowz |
| Portable, linked | License checks | Knowz |
| Install or upgrade | Image downloads | The registry |
| Sync, sharing or federation set up | The items chosen | The other instance |
| `Anydoc__Ocr=hosted` | Scanned PDFs | A hosted OCR service. Off by default |

With local models and none of the optional rows, notes stay on the machine.

## Data model

A **tenant** is a workspace and the hard border between customers. Users belong to one or more tenants. **Vaults** hold **knowledge items** and can be nested. Access is given per vault. Items have attachments, tags, topics, comments, versions, and entities found by AI. All IDs are GUIDs.

An upload is stored, its text extracted, cut into chunks, embedded, then summarized and indexed. A keyword match can work before the embedding is ready.

## API

REST and JSON under `/api/v1`. Send one of:

```text
Authorization: Bearer JWT_FROM_SIGN_IN
X-Api-Key: PERSONAL_KEY
```

Self-Hosted has no published API description unless Swagger is on. The endpoint classes are in `src/Knowz.SelfHosted.API/Endpoints` in the public source.

### Admin API

Self-Hosted 0.21.0. Paths start with `/api/v1`. They need the Admin or SuperAdmin role.

| Area | Methods and paths |
|------|-------------------|
| Tenants | GET, POST `/admin/tenants`; GET, PUT, DELETE `/admin/tenants/{id}` |
| Users | GET, POST `/admin/users`; GET, PUT, DELETE `/admin/users/{id}` |
| User actions | POST `/admin/users/{id}/reset-password`; POST `/admin/users/{id}/generate-api-key` |
| Memberships | GET, POST `/admin/users/{userId}/tenants`; PUT, DELETE `/admin/users/{userId}/tenants/{tenantId}` |
| Vault access | GET, POST `/admin/users/{userId}/vault-access`; DELETE `.../{vaultId}`; POST `.../batch`; GET, PUT `.../permissions` |
| Settings | GET `/admin/config/categories`; GET, PUT `/admin/config/{category}`; GET `/admin/config/status`; POST `/admin/config/health` |
| Embedding size | GET `/admin/config/embedding-space` |
| Waiting jobs | GET `/admin/enrichment/outbox` |
| SSO | GET, PUT, DELETE `/sso/config`; POST `/sso/config/test` |
| Audit | GET `/audit-logs` |
| Export and import | GET `/portability/schema`; GET, POST `/portability/export`; POST `/portability/import/validate`; POST `/portability/import` |
| Own account | PUT `/account/profile`; POST `/account/change-password`; GET, POST, DELETE `/account/api-key` |
| Health | GET `/healthz`, without `/api/v1` and without sign-in |

On Portable and Knowz Cloud, read `/swagger/v1/swagger.json` from the running API, or use the CLI. Do not carry Self-Hosted paths over.

Responses can contain personal data or a newly created key. Ask for the fields you need and keep keys out of the chat. For a new key, have the person create it in the web app.

## MCP

Streamable HTTP at `/mcp`. Knowz Cloud signs in through the browser. A local install takes a personal key. The tools differ by edition and version: read the list from the server, or run `knowz capabilities --json`.
