# Async Amend Protocol Reference

## Why `amend_knowledge_async`

- The older `amend_knowledge` tool is **deprecated** (removal no earlier than `2026-08-01`) and itself now enqueues work asynchronously, returning `{ status: "queued", amendRequestId, message }`.
- `amend_knowledge_async` is the canonical tool and adds explicit client idempotency via `amendRequestId`.
- The Knowz MCP server does **not** implement `io.modelcontextprotocol/tasks`; polling `get_amend_request_status` is the supported completion mechanism under all MCP revisions (`2024-11-05` through `2026-07-28`).

## Request & Idempotency Contract

```json
{
  "id": "<knowledge-item-guid>",
  "instruction": "<concise natural-language delta>",
  "amendRequestId": "<client-generated-guid>"
}
```

- Reusing the same `(tenant, amendRequestId)` on network timeout or retry returns the existing request's current state without re-enqueuing a duplicate mutation.
- Amendments targeting the **same** knowledge item run serially; bursting many amends against one item queues them linearly. Independent items amend in parallel.

## Status State Machine (`get_amend_request_status`)

| Status | Terminal? | Action |
|---|---|---|
| `queued` | No | Wait briefly and poll again. |
| `processing` | No | Wait briefly and poll again. |
| `completed` | Yes | Confirm completion to the user (result includes updated content hash). |
| `staleBase` | Yes | Concurrent edit conflicted with the base version. Re-fetch `get_knowledge_item(id)` before proposing a new amend. |
| `failed` | Yes | Report `lastError` and attempt count; do not silently create a new item. |
| `cancelled` | Yes | Report cancellation; ask user before resubmitting. |
