# Knowz

**Your knowledge base, inside Claude.**

Knowz gives Claude a lasting memory. Decisions, conventions and lessons are saved once in your Knowz vaults and stay available in every conversation, whichever AI model you use.

## What you can do

- **Ask questions.** "What is our convention for error handling?" returns your team's own answer, with sources.
- **Save learnings.** Capture a decision or a pattern while you work.
- **Search by meaning.** Find items without the exact words.
- **Browse and amend.** See what a vault holds and correct one part of an item.

## Get started

1. Create an account at https://app.knowz.io/register if you do not have one.
2. In Claude Code, run `/mcp`, choose `knowz` and sign in with your browser.
3. Run `/knowz setup` to choose the vaults for this project.

## Commands

| Command | What it does |
|---|---|
| `/knowz ask "question"` | Answer from your vaults, with sources |
| `/knowz search "query"` | Find items by meaning |
| `/knowz save "insight"` | Save knowledge to the right vault |
| `/knowz amend "change"` | Edit part of an existing item |
| `/knowz browse [vault]` | See what a vault holds |
| `/knowz status` | Check the connection and routing |
| `/knowz setup` | Connect Knowz and choose vaults |

After you choose vaults, Knowz can also look up a past decision when you ask about one, and offers to save an insight worth keeping. It never saves without asking.

## How it connects

The plugin declares one remote MCP server, `https://mcp.knowz.io/mcp`, and you sign in with your browser. If you already use the `knowz` command line tool, the skills can use that connection too. The plugin contains instructions only: no scripts, no hooks and no programs.

## Privacy and support

- Privacy policy: https://knowz.io/privacy
- Support: support@knowz.io
- Source: https://github.com/knowz-io/knowz-skills

## License

MIT
