# Knowz for coding agents

**Field guide • 17 December 2026 • Knowz 0.17.1 and CLI 0.5.17**

Give an agent the project rule that changes its answer. Keep planning, editing, tests and review in Claude Code or Codex. **No separate hook command is required.** KnowzCode is a separate development workflow. Existing users can keep it.

## Choosing a decision source

Knowz 0.17.0 adds two opt-in task modes for Claude Code and Codex. Keep short stable instructions in the repo. Choose `reviewed` to retrieve specific synchronized local records offline, or `checked` to verify the selected records against the live vault on every task. Both require an exact project root, a named profile, owner review and permission to share. Follow [the private review steps](../knowz/skills/knowz-auto/references/guidance.md). Do not send digests or private previews in chat.

For discovery with the local full-text helper, a trusted vault entry can include these fields.

```markdown
- **Coding lookup**: local
- **Coding project**: Payments
- **Coding label**: Approved
```

Use the optional label only where the team uses that word. Relevance does not imply permission. Use 0.17.1 or later for the first local refresh of a checked project or when keeping an approval from 0.16.

## Start with a real decision

Suppose the ticket says “list overdue tasks.” A Los Angeles team may still be working on Monday when a server in UTC has moved into Tuesday. The code alone might never tell the agent which clock defines a business day.

1. Find the current, owner-approved rule for reports. Check its scope, revision and sharing permissions. If the team already maintains a short, current handbook, use it as a baseline.
2. Ask the agent to find the project decision, name the source and check the implementation. A useful answer says which day a test timestamp belongs to and why.
3. Test both sides of midnight and daylight saving boundaries. Confirm that archived tasks and private fields stay out of reports.
4. If the rule changes, update the canonical record with authorization. Verify it in a fresh session. An old local copy may still contain the previous rule.

## Set up once

Use one installation route for each client. Inspect existing plugins, project skills, instructions and MCP servers first. Back up local settings. If a multi-client installer reports an existing install and you decline overwrite, confirm each client's state separately. Do not force an overwrite into a shared checkout.

| Client | Setup | Check |
|---|---|---|
| Claude Code | In Claude Code, run `/plugin marketplace add knowz-io/knowz-skills`, then `/plugin install knowz@knowz-skills` and `/knowz setup`. If you already installed the [0.17.1 skills package](https://github.com/knowz-io/knowz/releases/tag/v0.17.1), use those components instead. | Open a fresh session. Check `/skills` and `/mcp` if using MCP. Standalone skills may work without a marketplace entry. |
| Codex | Add the marketplace with `codex plugin marketplace add https://github.com/knowz-io/knowz-skills.git` if absent, then `codex plugin add knowz@knowz-skills`. | Run `codex plugin list --marketplace knowz-skills`. Check for duplicate project skills and inspect `codex mcp list` if using MCP. |

The CLI and the Model Context Protocol (MCP) are separate connections. A signed-in CLI can work when an MCP server is signed out. Confirm the intended account and vault for each. Avoid adding two connections to the same endpoint for the same purpose.

### Preview and check the project

From a trusted project root with a signed-in [Knowz CLI](https://github.com/knowz-io/knowz-cli/releases/tag/v0.5.17), use the intended profile. Replace `work` with its actual name. The dry run previews choices without applying them.

```sh
knowz --version
knowz vault list --profile work --json
knowz repo agents --profile work --dry-run
```

To apply, run `knowz repo agents --profile work`, select the exact vault and clients, and review the proposed file changes. Choose **Guidance** for instructions alone. Choose **Verify** if you want supported reminders and participation receipts. Review client permissions and reopen the project. A receipt documents participation. It does not approve a decision.

```sh
knowz repo agents doctor --profile work
knowz repo agents search "reporting time zone" --profile work --json
```

The search reads the bound vault and records a local receipt. Check the returned vault ID, inspect an expected item, and verify that the agent applies it to a test. CLI checks alone cannot establish which instructions the host loaded. Doctor looks for CLI-managed sections. Local overrides can work while the guide check says “absent or changed.” Check the actual client context before reinstalling.

### Several projects or a change of teammate

The [team workflow preview](team-projects.md) covers a read-only dashboard, a setup command for teammates and recent handoffs. Run `knowz team --help` to check your CLI. The single-project steps above work independently of this preview.

### Pick the smallest mechanism that works

| Need | Use | Boundary |
|---|---|---|
| Occasional question | Ask for a scoped lookup by name | No observer or startup hook required |
| A specific subsystem | [Coding lookup](../knowz/README.md#coding-lookup-in-claude-code-and-codex) in a trusted CLI vault entry | Omitted or off by default. Host decides when to invoke it and whether to overlap file inspection |
| Current rules with no local store | Live | Sends short terms to the selected endpoint |
| Previously retained notes offline | Local | SQLite full-text search, no network fallback. Confirm freshness |
| Both sources | Hybrid | Parallel searches with ranked merging. A provisional local match may change |
| A few stable rules at startup | [Reviewed session guidance](../knowz/skills/knowz-auto/references/guidance.md) | Explicit review of 1–4 shareable records, seven-day approval, one project, optional hook |
| Changes to local Markdown notes | [Memory review](../knowz/skills/knowz-auto/references/memory.md) | Manual scan or opt-in watcher of one folder. Baseline first. Review before sharing |
| Who depends on a function | Use a repository index and caller graph alongside source inspection | Separate from vault search. Check the revision, re-exports and dynamic calls |

The coding helper uses one vault, a 1.5-second budget and at most four hits. A timeout means incomplete coverage. Continue independent work, but resolve mandatory policy questions before a consequential action. Keep secrets, prompts, code and personal data out of search terms. Do not copy restricted vaults to a workstation for convenience. Local copies may outlive revocation. A read permission does not automatically grant permission to share with a model.

### Retire a duplicate workflow safely

Inspect user and project scopes separately. Remove an unwanted KnowzCode plugin through its client manager. Check project-local copies, mandatory commands in instruction files, session hooks and duplicate agent definitions. Keep current acceptance criteria, owner instructions, security gates, tests, handoffs and historical decisions. Prefer local settings for personal preferences. Coordinate changes to tracked instructions with the team. Repeat the inventory in each new worktree.

## What changed

| Milestone | Effect |
|---|---|
| [March](https://github.com/knowz-io/knowz-skills/commit/4fc1077) | Knowz and KnowzCode shared a marketplace with separate roles. |
| [August](https://github.com/knowz-io/knowz-skills/commit/a073167) | The CLI skill gave agents a direct route to knowledge. |
| [November](https://github.com/knowz-io/knowz-skills/commit/5163f46) | MCP-served skills made playbooks available to compatible hosts. |
| [December 14](https://github.com/knowz-io/knowz-skills/commit/0d7265d) | Guided project setup covered multiple coding clients. |
| [December 15](https://github.com/knowz-io/knowz-skills/commit/f9d4b75) | Version 0.16 added bounded coding lookup, reviewed session guidance and local memory review. |

## What the evidence supports

In the [follow-up trial](./decision-lab/README.md), every agent could find the rule in the repository. Both Codex and Claude Code passed every task in all eight conditions, including the native baseline. In a separate handoff, the checkout explicitly marked the previous rule withdrawn. Agents asked six appropriate questions with the old note alone. They completed all six tasks in each condition that supplied the current rule, whether directly, via local SQLite or via a new hosted Knowz tenant. Across 30 reads per source, the median search plus verified record read took 385 ms locally and 1,187 ms live. This measured a controlled delivery path with three known decisions. The [48-session follow-up](decision-lab/scale/README.md) tested guided search over 2,103 local documents. A short current guide was fastest. The experimental reader recovered all six stale-copy handoffs through live reads. Explaining that an approval had expired reduced lookup attempts from 17 to six across six sessions. Independent multi-machine sync remains untested.

### Why the earlier numbers differed

In [36 coding attempts](./knowz-builders/README.md), all submissions passed the smoke tests. Full acceptance required additional project rules. Ticket-only agents scored 0/12, Knowz 9/12 and a current handbook 12/12. The three failed Knowz attempts had no successful retrieval recorded. The nine with verified delivery all passed. The final three used an experimental SQLite worker with approved content checks. This is not a shipping default.

These were three synthetic tasks on one model. A current handbook was excellent. The experiment isolates delivery of private requirements and cannot establish general productivity or cost savings. The next test is whether a second agent can reliably use a changed rule and stop using a withdrawn one across machines. Measure successful repairs, unauthorized or stale results, elapsed time and uncached tokens against a maintained local baseline.
