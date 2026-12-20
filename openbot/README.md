# Knowz for OpenBot

[OpenBot](https://openbot.run) agents can reach Knowz in two ways:

- **The Knowz app** in OpenBot's Apps marketplace connects the hosted Knowz MCP server (`https://mcp.knowz.io/mcp`) with browser sign-in.
- **The `knowz-lookup` skill** in this folder tells an agent how to look up knowledge. It uses the `knowz` CLI when the CLI is installed and signed in, and the Knowz app's MCP tools otherwise.

The skill is read-only. It holds no credentials and runs no hooks.

## Install the skill

OpenBot can install a skill from a GitHub link. Give it the folder link, not the repository root, because the root holds the skills of every other host too:

```text
https://github.com/knowz-io/knowz-skills/tree/main/openbot/knowz-lookup
```

OpenBot pins the commit that the link resolves to. To install by hand instead: OpenBot reads skills from the folders of the Agent Skills specification. Copy `knowz-lookup/` to one of these:

| Folder | Which agents get it |
| --- | --- |
| `~/.agents/skills/knowz-lookup` | Every agent on this computer, Claude Code included (OpenBot passes it on) |
| `<workspace>/.agents/skills/knowz-lookup` and `<workspace>/.claude/skills/knowz-lookup` | The agents of one workspace (Claude Code reads only `.claude/skills`) |

```sh
mkdir -p ~/.agents/skills
cp -R openbot/knowz-lookup ~/.agents/skills/
```

Then do one or both:

- Install the CLI and sign in: `npm install -g @knowzai/cli`, then `knowz login`.
- Add the Knowz app from Marketplace, Apps, and sign in through the browser.

Ask an agent to check that it works, for example: "Check Knowz for what we decided about the release process."

## Why CLI or MCP, and not a CLI app

The CLI has no stdio MCP server for vaults. `knowz mcp serve` serves only a local repository's code index and never contacts Knowz. The npm package `@knowzai/mcp` is an installer for other clients, not a server. So the CLI path is a skill that runs `knowz search`, `knowz ask` and `knowz knowledge get`, and the MCP path is the Knowz app.

## Names

The skill is named `knowz-lookup` so that it does not collide with the Codex skills (`knowz-search`, `knowz-ask` and others), the Claude Code plugin skills (`knowz`, `knowz-auto`, `knowz-cli`) or the MCP-served skills (`knowz-vault-*`) when an agent also has those.

## Marketplace

OpenBot app listings must leave `skills` empty until pinned skill versions exist, so this skill cannot ship inside the Knowz app listing yet. Until then it is installed by hand, or submitted to OpenBot's Skills marketplace, where OpenBot reviews community submissions. When listings can pin skills, add it to the Knowz app listing.
