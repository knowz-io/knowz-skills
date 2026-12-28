# The Pending Queue (`knowz-pending.md`)

`knowz-pending.md` in the project root holds captures that could not be sent. It is a local safety net, not a record: do not commit it. `/knowz flush` sends its blocks and removes each one when the write is confirmed.

## Block format

Every block sits between `---` lines:

```markdown
---

### {ISO timestamp} -- {title}
- **Operation**: create | amend | update
- **Idempotency Key**: {operation | vault | KnowledgeId or subject | title | short hash of the payload}
- **Queue Status**: pending
- **KnowledgeId**: {id; required for amend and update, omitted for create}
- **Category**: {category}
- **Target Vault**: {vault ID or name; `ask` when nobody has chosen one}
- **Source**: {knowz-skill | knowz-auto | knowzcode | …}
- **Payload**:
{full content for create and update; only the change for amend}

---
```

A block starts at a `---` line that is followed by a `### {timestamp} -- {title}` heading, and runs to the last `---` line before the next such start or the end of the file. Any other `---` line belongs to the payload: keep it, and never cut a payload there.

Before adding a block, read the file. If a block with the same key and payload is already there, do not add another. The same key with different content is a collision: stop and report `IDEMPOTENCY_KEY_COLLISION`. Never queue an amend or update without its `KnowledgeId`, and never put a timestamp, session ID, or attempt number in a key.

## Flushing

1. Read `knowz-pending.md`, and the older `knowzcode/pending_captures.md` if it exists. Bring old blocks to the current format without losing anything: `Target Vault Type` becomes `Target Vault`, `Content` becomes `Payload`, a missing `Operation` means `create` only when no `KnowledgeId` is present, and a missing key is derived from the fields above. When moving a block between files, add it to the new file before removing it from the old one.
2. Show the user how many captures are waiting and for which vaults, then continue on a yes.
3. For each block, resolve one vault and one connection (Step 1 of the Knowz skill). When `Target Vault` is `ask`, or fits several vaults or none, ask the user, write the chosen ID into the block, and derive its key again. Skip and report blocks that are malformed or marked `superseded`.
4. Check before writing, so that a repeated flush never duplicates:
   - **create**: search the vault for the title. The same content is already there: count it as done. Nothing similar: create it. Something similar but different: leave it queued and report it.
   - **amend, update**: read the exact `KnowledgeId`. The change is already there: count it as done. The item is missing: leave it queued and report it. Never turn it into a create.
   - **update** also replaces the whole body. If the item's `updatedAt` is later than the block's timestamp, show the user both versions and ask: send the queued one, merge the change into the current one as an amend, or drop the block. Without an answer, leave it queued.
5. Write each block once. Over MCP, amend with `amend_knowledge_async` and a GUID derived from the key, and poll `get_amend_request_status` until it finishes. Over the CLI, use `knowz knowledge create`, `amend`, or `update`, and follow "Amend over the CLI" in the Knowz skill. Only `completed` counts as done: leave `staleBase`, `failed`, and `cancelled` blocks queued and report the error.
6. Remove a block only after its write is confirmed. If the file cannot be updated, stop and report the key so that the next flush checks first.
7. Report how many were created, amended, updated, already there, and left, with the reason for each one left.
