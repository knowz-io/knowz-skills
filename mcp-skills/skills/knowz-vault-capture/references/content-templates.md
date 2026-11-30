# Knowz Knowledge Capture Templates

## Category Signal Guide

| Signal Words | Category |
|---|---|
| pattern, reusable, utility, helper | `Pattern` |
| chose, decided, opted, because, trade-off | `Decision` |
| workaround, limitation, instead, temporary | `Workaround` |
| faster, optimized, reduced, cache, performance | `Performance` |
| security, vulnerability, sanitize, auth, encrypt | `Security` |
| always, never, standard, rule, convention | `Convention` |
| *(no clear match)* | `Note` |

## Title Format

```text
{Category}: {Descriptive summary naming key technologies or components}
```

## Default Content Template

Use a project's `knowz-vaults.md` per-vault template when present; otherwise use:

```markdown
[CONTEXT] Where and why this arose — system, component, technology, versions, and problem statement
[INSIGHT] The reusable knowledge — concrete, self-contained, and actionable (include file paths, commands, or short code snippets where helpful)
[RATIONALE] Why this approach was chosen, alternatives considered, and known trade-offs or caveats
[TAGS] category, technology, domain keywords
```

## Quality Checklist Before Saving

- Makes sense standalone 6 months later without the original chat thread.
- Names exact libraries, services, endpoints, config keys, or file paths.
- Captures *why* (trade-offs and rejected alternatives), not just *what*.
- Avoids secrets, credentials, API keys, and personal tokens.
