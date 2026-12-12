# Connecting Knowz over MCP

Used by `/knowz setup` when no connection works yet, and for MCP errors. Replace the endpoint with `mcp_endpoint` from `enterprise.json` when that file exists in the plugin root.

| | |
|---|---|
| **Production endpoint** | `https://mcp.knowz.io/mcp` |
| **Development endpoint** (`--dev`) | `https://mcp.dev.knowz.io/mcp` |
| **Transport** | Streamable HTTP (`--transport http`), never `sse` |
| **Sign-in** | Browser (OAuth), or an API key for machines without a browser |

## Browser sign-in (recommended)

```bash
claude mcp add --transport http --scope user knowz https://mcp.knowz.io/mcp
```

Adding the server does not sign in. The user then does one of these:

- in a terminal, `claude mcp login knowz`, then a new Claude Code session, or
- a new Claude Code session, then `/mcp`, choose `knowz`, and sign in.

Until then `claude mcp get knowz` reports that the server needs authentication, and no Knowz tools appear. Restarting again does not help; signing in does.

## claude.ai connector

People who sign in to Claude Code with a claude.ai account can add Knowz as a custom connector in claude.ai settings, with the URL `https://mcp.knowz.io/mcp`. It appears in new Claude Code sessions as `mcp__claude_ai_<connector name>__…`.

Do not also add a local server for the same URL. Claude Code prefers the local entry and hides the connector, so an entry that is not signed in replaces one that works.

## API key, for machines without a browser

Show this for the user to run in their own terminal. Do not ask for the key in chat, where it would be kept in the transcript. If the user pastes one anyway, do not repeat it, and suggest replacing it afterwards.

```bash
claude mcp add --transport http --scope user knowz https://mcp.knowz.io/mcp \
  --header "Authorization: Bearer YOUR_KEY"
```

Keys are created at https://app.knowz.io/settings/api-keys. Do not search config files for existing keys.

## Scope

| Scope | Who sees it | Use it for |
|---|---|---|
| `user` (default here) | You, in every project | Almost everyone |
| `local` | You, in this project only | Different accounts per project |
| `project` | Everyone with the repository, through `.mcp.json` | A shared server entry. Never put a key in it; each person signs in with `/mcp` |

## Other commands

```bash
claude mcp get knowz       # one server's status; does not list claude.ai connectors
claude mcp list            # all servers
claude mcp remove knowz    # remove the entry and its sign-in
```

Remove an existing entry only after the user agrees, and only when its replacement is ready.

**Gemini CLI:** add this to `.gemini/settings.json`, then run `/mcp auth knowz` in Gemini CLI. Offer it only when the user asks to connect Gemini.

```json
{ "mcpServers": { "knowz": { "httpUrl": "https://mcp.knowz.io/mcp", "authProviderType": "dynamic_discovery" } } }
```

## Protocol compatibility

The server speaks MCP `2024-11-05` through `2026-07-28`, and the client picks the revision. Nothing needs to change when a client upgrades.

- Under `2026-07-28` ("MCP 2.0", stateless) every request authenticates on its own, so credentials must be on the server entry.
- Clients may cache the tool list for 5 minutes. A new session shows new tools at once.
- Long amends stay tool-based: `amend_knowledge_async`, then `get_amend_request_status` until `completed`, `staleBase`, `failed`, or `cancelled`. The server does not offer `io.modelcontextprotocol/tasks`.
- Servers may also serve the `knowz-vault-*` playbooks through `io.modelcontextprotocol/skills` (SEP-2640). This plugin still owns setup, `knowz-vaults.md`, and the pending queue.
- A proxy in front of the server must pass `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`, and `Authorization` through unchanged.

## Protocol Version Errors

| Symptom | Meaning | Fix |
|---|---|---|
| JSON-RPC `-32022`; `data.supported` lists versions | The client asked for a revision the server does not speak | Update the MCP client, or the self-hosted Knowz MCP image |
| JSON-RPC `-32020`, HTTP 400 | MCP headers are missing or do not match the body | A proxy is changing headers; let them through |
| JSON-RPC `-32601` on `initialize` or `ping` | A `2026-07-28` client used a method that revision removed | Client bug; update the client |
| HTTP 405 on `GET /mcp` | Expected; the server keeps no stream open | None |
| `401`, or "needs authentication" | Not signed in, or the sign-in expired | `/mcp`, or `claude mcp login knowz` |
| Connection error | The endpoint is unreachable | Check the network, then https://status.knowz.io |
