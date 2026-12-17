---
name: knowz-secrets
description: "Use for Knowz encrypted Secrets, API keys, passwords, tokens, private keys or messages, private file handoff, clipboard use or secret references. Route sensitive saves here before normal knowledge tools."
user-invocable: true
---

# Knowz Secrets

Work from intent and non-sensitive metadata. Never ask for a value, recovery key or passphrase
in chat. Never open the input or output file, inspect the clipboard, observe the private terminal
or browser, or put values into command arguments, tool output, logs, notes, memory or offline
queues. If a credential already appeared in chat or logs, recommend rotation at the issuer
without repeating it. A detector can miss secrets. For mixed notes, have the owner separate the
value privately before saving independently sanitized text and an optional reference.

## Save or generate

Confirm the intended account and encrypted vault. Respect project routing. Never default to
another account, switch to broader sharing or install software to work around missing access.
Have the owner open **Secrets → New secret** privately, enter a neutral label, select **Only me**
and retain the independent passphrase separately from the vault key. A random token works for
systems that accept user-chosen secrets. Obtain service API keys from the service itself.

For a CLI request, have the owner check the installed CLI's subcommand help in a private terminal.
Only suggest commands whose flags exist. If unavailable, use the web workflow or stop. Use
placeholders for non-sensitive metadata. The owner runs these commands outside the agent session.

```sh
knowz secret create --profile PROFILE --vault VAULT_ID --label LABEL --reference-only
knowz secret create --profile PROFILE --vault VAULT_ID --label LABEL --file PRIVATE_PATH --reference-only
knowz secret create --profile PROFILE --vault VAULT_ID --label LABEL --generate token
knowz secret create --profile PROFILE --vault VAULT_ID --label LABEL --generate ed25519
```

The owner can share a reference like `knowz-secret:v1:<uuid>` and the public signing key.
A reference identifies a record and grants no access. An imported file remains on disk.

## Use a secret

- For the clipboard, have the owner choose **Copy value** or **Copy** inside Secrets and paste
  directly into the intended app. Clearing is best effort. History and sync may retain copies.
- For a temporary file, have the owner run the following in a separate terminal and give the
  path directly to the app. Leave the process running through cleanup. Check for leftovers
  after a crash. Anyone with the same OS privileges may read the file.

```sh
knowz secret list --profile PROFILE --vault VAULT_ID --references
knowz secret use REFERENCE --profile PROFILE --vault VAULT_ID --temp --ttl 30
```

## Already authorized isolated tools

Only use a tool the owner has already isolated from agent shell and filesystem access and
explicitly authorized for this request. The owner fixes the target, inputs and consumer.
Call the matching tool once with `{}` and never retry, including after a timeout.

- `generate_personal_secret` returns a reference and optionally a public signing key.
- `deliver_personal_secret` reports when the delivery window closed. Confirm app consumption
  separately. Do not claim the app used the secret based on that receipt.

Never launch or restart a host, grant access, change credentials or fall back to a plaintext
operation. If the tool is absent, explain the private owner workflow.
