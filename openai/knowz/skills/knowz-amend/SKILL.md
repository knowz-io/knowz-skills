---
name: knowz-amend
description: >-
  Make a small edit to an existing Knowz item, such as fixing a typo or adding a line. Use when the user asks to change something already saved in Knowz.
---

# Edit a Knowz item

1. Find the item by the ID the user gave, or with `search_knowledge`, and confirm it is the right one. Read it with `get_knowledge_item`.
2. Write the change only, for example "add that this does not apply to the EU region", not a rewritten item.
3. Show the user the item and the change, and wait for a yes.
4. Call `amend_knowledge_async` with the item `id`, the `instruction` and a new GUID as `amendRequestId`. Use the same GUID if you retry.
5. Call `get_amend_request_status` until it reports `completed`, `staleBase`, `failed` or `cancelled`. If it did not complete, say so and ask what to do. Do not create a second item instead.

Never add passwords, API keys, tokens, payment card numbers, health records or government ID numbers.
