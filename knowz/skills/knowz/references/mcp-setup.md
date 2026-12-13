# Connecting Knowz over MCP

Used by `/knowz setup` when no connection works yet, and for MCP errors.

| | |
|---|---|
| **Server** | `knowz`, declared by this plugin in `.mcp.json` |
| **Address** | `https://mcp.knowz.io/mcp` |
| **Transport** | Streamable HTTP |
| **Sign-in** | Browser (OAuth), which the user starts from `/mcp` |

## Sign in

The plugin declares the server, so Claude Code lists it under `/mcp` from the moment the plugin is enabled. Nothing has to be added, by Claude or by the user. Listing the server does not sign in:

1. The user runs `/mcp`, chooses `knowz`, and signs in through the browser.
2. The Knowz tools then appear as `mcp__plugin_knowz_knowz__…`. If the running session does not show them, a new session does.

Until then `/mcp` shows the server as needing authentication, and no Knowz tools exist. Restarting does not help; signing in does.

If `/mcp` lists no `knowz` server, the skills were copied into the project without the plugin. The user installs the Knowz plugin (`knowz@knowz-skills`), or uses the Knowz CLI.

## A machine without a browser

Use the Knowz CLI there. `knowz login --sso --no-open` prints a link and a code to open on another device. `knowz login --key-stdin` reads an API key from standard input; keys are created at https://app.knowz.io/settings/api-keys.

The user runs these in their own terminal. Do not ask for the key in chat, where it would be kept in the transcript. If the user pastes one anyway, do not repeat it, and suggest replacing it afterwards. Do not search config files for existing keys.

## claude.ai connectors

A Knowz connector that the user already has in claude.ai appears in Claude Code as `mcp__claude_ai_<connector name>__…`. The skill uses it like any other connection.

A connector can point at the same address as this plugin's server. `/mcp` then lists both, and the connector keeps working while the plugin's server waits for sign-in. A user whose connector works needs nothing more: one connection is enough (Step 1), so do not ask them to sign in to the plugin's server as well.

If the user signs in to both, Claude Code connects to that address once. Which entry it uses depends on the kind of session, so go by the tool names the session has. A user who wants only the connector can turn the plugin's `knowz` server off in `/mcp`; Claude Code remembers that per project.

## A server the user added earlier

Earlier versions of this plugin had the user add the server themselves, usually under the name `knowz`. That entry still works. Claude Code prefers it to the plugin's declaration, and its tools stay `mcp__knowz__…`. Leave it alone.

For that entry, `claude mcp get knowz` shows the status and `claude mcp login knowz` signs in from a terminal. Suggest removing it only when the user asks to tidy up, and only after the plugin's own server is signed in.

## Self-hosted Knowz

An organization that runs its own Knowz gives its people its own build of this plugin. That build's `.mcp.json` declares the organization's server, and `enterprise.json` names its brand, so setup is the same as above.

Without such a build, reach a self-hosted Knowz through the Knowz CLI: the user runs `knowz login --self-hosted` in their own terminal. This plugin's text never adds a second server.

## Checking from a terminal

```bash
claude mcp list    # every server and connector, with its sign-in state
```

Gemini CLI has its own Knowz extension, which declares the same server. Point a user there when they ask to connect Gemini.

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
| `401`, or "needs authentication" | Not signed in, or the sign-in expired | `/mcp`, choose the Knowz server, sign in |
| Connection error | The endpoint is unreachable | Check the network, then https://status.knowz.io |
