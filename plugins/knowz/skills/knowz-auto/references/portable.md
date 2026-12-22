# Portable project decisions · opt-in local preview

A single owner can share small typed facts across explicitly selected checkouts and client profiles on one machine. Normal coding prompts work after setup. This is a local authority for parameters the owner can retain offline and share with every model in each selected profile. It has no remote permissions or sync, no subscription requirement and no publisher. Keep restricted material on [checked guidance](guidance.md). Leave personal preferences in native memory.

Use a trusted installation outside the checkout, a private terminal, a POSIX system and Node 22.13 or newer with SQLite. Only the owner may enable, import, approve, correct, withdraw or change destinations. Do not ask an agent to approve its own draft. Do not put a review token, preview, database, export or private binding in project instructions.

## 1. Preview the binding

Set these variables in the operator's terminal. The helper is in both plugins under skills/knowz-auto/scripts. Use stable absolute paths. Select one or more existing, canonical project directories. In this example both clients may propose a fact and both may receive an approved fact.

```sh
helper="/absolute/installed/path/skills/knowz-auto/scripts/portable.mjs"
store="$HOME/.knowz-reports"
umask 077
mkdir -p -m 700 "$store"
cat > "$store/setup.json" <<'JSON'
{
  "project": "reporting",
  "identity": "local-owner",
  "vault": "reports-offline",
  "roots": ["/absolute/checkout-one", "/absolute/checkout-two"],
  "observe": ["claude", "codex"],
  "retain": true,
  "share": ["claude", "codex"],
  "topics": [{
    "id": "daily-report",
    "authority": "owner",
    "phrases": ["daily report", "reporting day", "overnight entries"],
    "fields": ["rollover", "zone"],
    "template": "The daily report rolls over at {rollover} in {zone}."
  }]
}
JSON
node "$helper" plan "$store" < "$store/setup.json"
```

Use a new directory outside all checkouts. Review the resolved roots, directory identities, recipients, scope labels and output key. Project, identity, topic and vault are local labels beginning with a lowercase letter, followed by lowercase letters, digits or hyphens. Identity describes this OS user's local store. It does not authenticate a remote user, model or vault. Use separate OS accounts for separate trust boundaries.

- `observe` selects which host may propose from explicit user input. Set it to `[]` to disable automatic drafts. `retain` permits new local drafts, including manual imports. Existing approvals are independent.
- `share` lists recipients for model delivery. Set it to `[]` for an inbox only. Matching still examines hook input locally. Unrelated prompts and tool output are never saved by the helper.
- `owner` identifies the current project authority for the named topic. `advisory` asks the client to resolve conflicts with the owner. Neither grants tool permissions. Host instructions and access controls still apply.
- Use precise lowercase phrases. A phrase matches consecutive normalized words. A match can be wrong. Ambiguous matches withhold all values.
- A template is optional. Supply a literal sentence with one whitespace-separated placeholder per field. It must match the entire statement. Templates opt in to capture of statements even when they lack a special prefix. Values are safe integers, booleans, 24-hour times or validated time zone names. No arbitrary strings. Avoid identifiers, credentials or other sensitive parameters.

## 2. Enable and connect

Supply the exact key from the preview. Repeating enable for the same binding is safe. A changed binding requires a separate directory and review. Do not move or copy the database to change a binding.

```sh
node "$helper" enable "$store" REVIEWED_SETUP_KEY < "$store/setup.json"
node "$helper" hooks "$store" claude bound
node "$helper" hooks "$store" codex bound
```

Each hooks command only prints a fragment. Merge its event groups once into a trusted profile's existing hooks without replacing other groups. For Claude Code use settings.json in the chosen Claude configuration directory. For Codex use hooks.json in the chosen CODEX_HOME. Do not add the remote MCP service to try this. Review the exact commands, approve them in the host, restart and check /hooks. Keep client trust protections enabled. Recheck paths and approvals after upgrades. The helper never edits CLAUDE.md, AGENTS.md or generated native memory. Do not install more than one handler for the same decision.

The example explicitly opts into `bound`. On a matching prompt it sends up to 256 bytes of context, including a reminder to preserve existing behavior and test boundaries when space permits. For an owner topic with missing, ambiguous, expired, withdrawn or oversized evidence, the hook asks the host to stop the turn. Codex exec JSON can show zero tokens with no explanation. Check `why` below, review the decision and retry. Missing hooks, private sessions and I/O failures can bypass the stop. Never rely on it for access control.

Omit `bound` or use `prompt` for a nonblocking hint. Both modes use only UserPromptSubmit. Neither runs at session start or reads tool output. The helper works offline. Whatever the hook delivers becomes visible to the selected model and may leave the machine through the client.

Hooks receive data from the host. There is no reliable universal private-chat flag. For a private session use an unenrolled profile, disconnect the hooks, or launch both with KNOWZ_PRIVATE=1 in their inherited environment. KNOWZ_CAPTURE=off turns off automatic drafts only. The helper also skips identifiable private and subagent hook events. Native /memories or /memory settings do not turn off third-party hooks. Do not use this on managed, shared or restricted sessions without an independent isolation boundary. An agent with access to the same owner's filesystem can read or change local state directly.

## 3. Learn, review and correct

Tell either client the exact template sentence, for example “The daily report rolls over at 04:00 in Australia/Brisbane.” Alternatively send a single structured line.

```text
Project decision: daily-report rollover=04:00 zone=Australia/Brisbane
```

A candidate is private. Neither a successful hook nor the assistant saying it remembered something is an approval. In a private terminal run

```sh
node "$helper" inbox "$store"
node "$helper" inspect "$store"
node "$helper" why "$store" daily-report
```

The why command explains the current routing decision, authority, source, revision, scope and age without showing values or private proposals. It cannot prove what an earlier model used. Compare the topic and revision shown in the earlier hook, if available.

With one draft, inbox previews the exact revision, prior record, competing proposals, destinations and recipients. Type `approve` only for that exact change. With multiple drafts pass the chosen token after the store. Alternatively use the explicit review commands below. Approval replaces the topic head and clears competing proposals for that topic. A revision or competing-draft change invalidates the preview. Delivery expires after seven days. Inspect reports the scope, source, time and revision. Timestamps are Unix seconds. Ask “Fix the daily report so overnight entries land on the right day. Add regression tests.” in another approved checkout. Check the resulting patch. Delivery cannot guarantee correct implementation.

```sh
node "$helper" review "$store" DRAFT_TOKEN
node "$helper" approve "$store" DRAFT_TOKEN REVIEW_DIGEST
node "$helper" dismiss "$store" OTHER_DRAFT_TOKEN
```

To correct a rule, tell the other client the revised sentence and use inbox again. To deliberately restore an old value or renew an expired approval, use the owner-only correction route and review again. The propose command accepts the same input for a new fact.

```sh
printf '%s\n' 'Project decision: daily-report rollover=06:00 zone=Australia/Brisbane' |
  node "$helper" correct "$store"
node "$helper" inbox "$store"
node "$helper" review-withdraw "$store" daily-report
node "$helper" withdraw "$store" daily-report WITHDRAW_DIGEST
```

Withdrawal replaces the current value with a tombstone. Previously seen values are suppressed during automatic capture and native import. This prevents a simple replay. A subsequent new proposal still needs explicit review. A changed or deleted source file cannot withdraw a decision.

## 4. Bring existing project notes

Select a single owner-readable regular Markdown file, outside the checkout if possible. For Claude choose an individual note whose frontmatter marks it as project. The [optional watcher](memory.md) can help identify changed notes. For Codex inspect generated summaries read-only, then select just an eligible file. Never ingest a whole profile. Review locally first. Only exact typed lines or configured sentences are candidates. Manually restate free-form facts via propose after owner review. The filter cannot recognize all private material.

```sh
node "$helper" preview "$store" claude "/absolute/project-note.md"
node "$helper" import "$store" claude "/absolute/project-note.md" SELECTION
node "$helper" inbox "$store"
```

If a native note uses a different sentence, append the same one-time template to preview and import. This only selects values for an already configured topic. It cannot change the future capture rules. Review each match yourself. For example, a Claude-generated note in the study added the word “timezone”.

```sh
shape='The daily report rolls over at {rollover} in {zone} timezone.'
node "$helper" preview "$store" claude "/absolute/project-note.md" --template daily-report "$shape"
node "$helper" import "$store" claude "/absolute/project-note.md" SELECTION --template daily-report "$shape"
node "$helper" inbox "$store"
```

Replace claude with codex for an explicitly chosen Codex Markdown file. Selection is bound to the path, contents and line number. A change before import invalidates it. After import the draft is an independent snapshot. Source digests and client survive export. Original paths and unrelated note bodies stay out. Identical values deduplicate across renames. Unavailable sources, closed conversations, implicit preferences, usage history and host summaries do not migrate wholesale.

## 5. Leave

Export in a private terminal before removing access. Disable is independent of export.

```sh
umask 077
node "$helper" export "$store" > "$store/decisions.json"
node "$helper" disable "$store"
node "$helper" inspect "$store"
```

Copy the JSON to a private location outside the store. No account is needed to read it. Schema `knowz.local.v1` contains project, identity, vault, topic definitions, exportedAt and one record per topic. The record has id, revision, source, at, expires and state. Only approved records contain values. An expired approval remains recoverable but needs fresh review before sharing. A withdrawn record has no body. Preserve tombstones. Never merge in an older snapshot as a replacement for a newer one. Export is a point-in-time copy, with no live access check. Read current values and the status of expired or withdrawn entries with standard Python 3.

```sh
python3 "$(dirname "$helper")/portable-reader.py" < "$store/decisions.json"
```

Remove just the printed hook groups. Restart clients and verify /hooks. Remove the plugin with each host's plugin manager if desired. Claude can retain a cached copy. Disable leaves local drafts, fingerprints and history metadata on disk. Delete the dedicated directory separately only after verifying your export. Prior model inputs, native notes, conversation history, independent exports, backups and synchronized copies may survive. Review Claude's /memory and project files. Use Codex /memories to manage future use and generation, and the host's controls for deletion. Do not edit generated Codex state. No cloud item changes when you leave.
