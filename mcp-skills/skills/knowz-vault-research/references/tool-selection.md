# Knowz MCP Read Tool Selection

Choose the narrowest tool that answers the user's question without flooding context.

| Goal | Preferred MCP Tool(s) | Notes |
|---|---|---|
| Discover vaults and IDs | `list_vaults(includeStats: true)` | Only for browsing or unresolved IDs. Skip for general discovery. |
| Semantic/hybrid search | `search_knowledge` | Omit `vaultId` for authorized unbound discovery. For one vault set `vaultId` and `includeChildVaults: false`. Use `tags` + `requireAllTags` for tag filtering. |
| Synthesized Q&A | `ask_question` | Use `researchMode: true` for architectural, comparative, or multi-part questions; pass `conversationId` for follow-ups. |
| Evidence-backed agentic search | `advanced_search`, `list_matching_items` | Use when deterministic source summaries or collection matching are needed. |
| High-level vault subject map | `get_vault_map` | Returns overview, pinned/active/suggested subjects, freshness, links, and finding counts (paginated via `cursor`). |
| Compiled knowledge pages | `list_pages`, `find_pages`, `get_page` | Quoted passages in `get_page` are verbatim from sources; check freshness before treating as current. |
| Coding task brief | `get_brief` | Token-budgeted brief from compiled module pages with `file:line` citations. |
| Vault health & gaps | `list_findings`, `get_statistics`, `count_knowledge` | Surfaces tensions, unresolved references, thin pages, and unread sources. |
| Topics & vault browsing | `list_topics`, `get_topic_details`, `list_vault_contents`, `list_knowledge_items` | Paginate `list_knowledge_items` rather than assuming all items fit in one page. |
| Entities & history | `find_entities`, `get_version_history`, `list_comments` | Useful for attribution, change audit trails, and threaded discussions. |
| Large document reading | `inspect_document_map`, `search_document_text`, `get_document_window` | Inspect structure and pull bounded windows before calling `get_knowledge_item` on huge docs. |
| File/title pattern lookup | `search_by_file_pattern`, `search_by_title_pattern` | Supports `*` and `?` wildcards. |
| Code/knowledge graph | `graph_query` | Returns bounded structural evidence; keep `git_code_graph_scope` and `git_hub_summaries` read-only unless user approves edits/cost. |
| Todos | `list_todos`, `get_todo_summary` | Deterministic task queries across statuses, due buckets, priorities, and vaults. |
