# Setup Flow: Choosing Vaults

Used by `/knowz setup` step 3, by `/knowz status` when it offers to create the routing file, and by `/knowzcode:setup`. It needs a working connection (Step 1 of the Knowz skill).

## 1. List the vaults

Run the list-vaults operation on the resolved connection. When several Knowz connections are present, list the vaults of each one and label them with the connection, because they may be different accounts.

## 2. Create `knowz-vaults.md`

**The account has vaults.** Pick the ones that fit this repository:

- the vault whose name or description matches the repository or product name,
- vaults described as engineering, architecture, code, decisions, or conventions,
- one general vault as the default, if nothing else fits.

Select at most five. Infer the rules from the name and description:

| Vault looks like | When to query | When to save |
|---|---|---|
| Engineering, architecture, decisions | Before design decisions; "why did we"; conventions | Decisions, conventions, workarounds |
| Code, patterns, examples | "How did we build"; looking for prior art | Reusable patterns, gotchas, performance facts |
| Process, wiki, handbook | Team process, onboarding, policy | Process and policy changes |
| Anything else | Questions on the topic in its description | Durable learnings on that topic |

Build the file from [vault-routing-template.md](vault-routing-template.md), with a **Connection** line for every vault, and show it once:

```
Knowz has {N} vaults. For this project I suggest:

{the finished knowz-vaults.md}

Not included: {up to 10 other vault names, then "and N more"}
```

Ask "Write this file?" with **Yes**, **Change vaults**, and **Cancel**. Ask nothing about individual rules; the user can edit the file later.

**The account has no vaults.** Suggest one named `{project} Knowledge`, described as "Decisions, conventions, patterns, and lessons for {project}". Create it on a yes, then write the file.

## 3. Update an existing file

Read it first. Keep rules the user wrote. Propose only these changes, as one list with one confirmation:

- vault IDs that are no longer on the server,
- vaults that fit the project but are missing,
- a missing **Connection** line.

## 4. Commit or ignore

The file holds vault names, IDs, and rules, with no credentials. Suggest committing it so teammates get the same routing. A teammate on another kind of connection can ignore the **Connection** line: the vault ID is what matters, and Step 1 falls back to whatever reaches it.
