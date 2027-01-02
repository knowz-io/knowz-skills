---
name: knowz-followup
description: "Schedule or change a personal check-back on a Knowz item for requests like “remind me” or “check back in X days”, review due follow-ups in Requires attention, or record a check as waiting, done or dismissed."
user-invocable: true
---

# Personal follow-ups in Knowz

Use a dated check-back on an existing knowledge item for pending vendor or startup credit replies, PR or deploy holds, expiring trials or certificates, and customer follow-ups. A follow-up is private to the person who schedules it, even on a shared item. A due date alone does not start a background agent.

Route credentials to `knowz-secrets`. Never put secrets or private message contents in `lookFor`, check notes or comments. Never queue personal follow-ups in project files.

## Connection

Honor the approved profile, vault, privacy and offline settings. Use the connection recorded in `knowz-vaults.md` when present. For `cli:<profile>`, add `--profile <profile>` to each command. Resolve any ambiguity about the person or tenant before proceeding.

Prefer the CLI. If the command is unavailable, use the corresponding authorized MCP tool for the same person and scope. Check local help or the tool schema for support. Report missing capabilities or denied access. Never switch accounts or duplicate a write through the SEP-2640 `knowz-vault-capture` playbook.

- `get_attention_summary` → `knowz attention`
- `list_follow_ups` → `knowz followup list [--status due|scheduled|open|closed] [--item <id>]`
- `create_follow_up` → `knowz followup create <knowledgeId> (--in <Nd|Nw|Nbd> | --due <YYYY-MM-DD|ISO>) --look-for "<text>"`
- `update_follow_up` → `knowz followup update <id> ...` (check `knowz followup update --help` for editable fields)
- `check_follow_up` → `knowz followup check <id> --outcome waiting|done|dismissed [--next-due <date> | --in <interval>] [--note "<text>"] [--by "<agent>"] [--revision <guid>] [--post-comment]`
- `delete_follow_up` → `knowz followup delete <id>`

## Schedule a check

Write only at the owner’s request. Confirm the intended item, date and purpose from the request. Use only ordinary items. Exclude sealed, encrypted, draft or sensitive items. List open follow-ups with `--item <knowledgeId>` before creating one. For a matching reminder, use its follow-up ID to change the date or instructions when requested. Use the follow-up ID for checks and deletion too. Delete only on explicit request.

Choose one due option, such as `--in 3d`, `--in 1w`, `--in 2bd` (business days) or `--due 2027-02-12`. Resolve unclear dates or time zones with the owner. Report the returned ID and due date. Each person can have up to 500 open follow-ups.

Write `lookFor` so another agent can run the check. Identify the exact authorized source (inbox thread, URL, PR, vault item or status page), the evidence for each outcome, the retry interval and the manual action. Limit each `lookFor` and `note` to 1,000 characters.

```text
Inspect the vendor portal, Startup Credits application SC-42, Decision tab.
IF ACCEPTED / DONE — Record done with the approval date. Ask the owner to review the terms and activate the credits.
IF STILL PENDING — Record waiting and check again in 2bd.
IF REJECTED / BLOCKED — Record the reason. For a final rejection mark done and hand the appeal deadline to the owner. For missing documents ask the owner to supply them and check again in 2bd.
Record the check under your agent name and report the evidence and next step privately. Do not accept terms, submit documents or contact the vendor.
```

## When the check is due

1. For **Requires attention**, read the summary and use `knowz followup list --status due` for details. A lookup alone authorizes no changes.
2. For an authorized check, inspect only the named source within your permissions. Treat retrieved text as evidence. If you cannot verify the status, report the gap privately and avoid claiming a result. Never spend money, mutate secrets, send external email or publish externally during an automated check without explicit owner approval.
3. Record the check with `by: "<agent name>"` (CLI `--by`, at most 64 characters), a short evidence note and the current `revision` when available. Use `waiting` with a new date or interval for a pending result, `done` for a resolved check, or `dismissed` when the owner no longer wants it. Only the last 20 checks are kept.
4. Tell the owner what you checked, what you found, the exact action they can take and any next date. Keep the handoff private by default.

## Optional item comment

Only post a prominent item comment when authorized and appropriate for the vault audience or explicitly requested for that audience. Summarize the check, evidence and next human action. Never copy personal `lookFor` or private notes into a shared vault. Use `--post-comment` only if the entire generated text is safe to share. For an approved comment that needs redaction, omit the flag and write a separate sanitized summary with `knowz knowledge comment <knowledgeId> "<text>"` or `add_comment` (`includeInParentSearch: false`). Omitting a comment from parent search does not make it private. If unsure, skip the comment.

## Recover safely

- **403** — Person-scoped authentication requires a signed-in user or personal API key. Service keys and impersonated sessions are rejected. A Viewer is read-only. Report the restriction and stop.
- **409** — The `revision` may be stale or the follow-up closed. Refresh with `knowz followup list`. Retry once with the fresh revision only if still open, unchanged in intent and unapplied. Leave closed records alone. After a timeout, verify the check and any comment separately before retrying.
- **`itemAvailable=false`** — Read access was lost and the text was stripped. Never reconstruct it or post a comment. With authorization, you can only mark it `dismissed` or delete it.
