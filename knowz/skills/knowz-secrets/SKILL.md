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

## When asked to use a license or key

Work from the owner's reference and the approved app. A reference alone grants no access.
For "use my license for this build", check for a preconfigured, isolated handoff for that
specific license and build. Follow the one-use instructions below if authorized. Otherwise
tell the owner how to provide it privately to the app. A path on a machine the agent controls
does not isolate the value. Never request unrestricted access to an account or its secrets.
Do not ask for a vault key or passphrase for a managed entry. If the owner is still saving
the item, offer the private browser flow first. Never report a save without confirmation.

## Save or generate

Confirm the intended account, workspace and protection. Respect project routing. Never default to
another account, switch to broader sharing or install software to work around missing access.
Never switch storage automatically after an unlock or import fails. An existing encrypted vault
still requires its own key. For a new license, offer the owner the managed option.

For a CLI request, have the owner check the installed CLI's subcommand help in a private terminal.
Only suggest commands whose flags exist. If unavailable, use the web workflow or stop.
The owner runs these commands outside the agent session using non-sensitive labels.

### Managed by Knowz

For private storage without a vault key or extra passphrase, have the owner open **Secrets →
Open managed secrets → New secret** in their own window. Enter a name and value and choose
**Save secret**. Managed secrets belong to this user in this workspace. Knowz can decrypt
them for authorized use. A full user session or personal API key can request an audited copy.
Use **Copy reference** to share the identifier alone.

If the owner selected managed storage and the CLI supports `--managed`, use an explicit profile.
List privately first to check for an existing entry. Choose create for a new value or rotate
to replace a confirmed reference. Use the hidden prompt or a protected file. Never send the
value to an agent. Rotate provider-issued credentials at the provider separately.

```sh
knowz secret list --managed --profile PROFILE
knowz secret create --managed --profile PROFILE --label LABEL --reference-only
knowz secret create --managed --profile PROFILE --label LABEL --file PRIVATE_PATH --reference-only
knowz secret create --managed --profile PROFILE --label LABEL --generate token
knowz secret rotate REFERENCE --managed --profile PROFILE --reference-only
knowz secret use REFERENCE --managed --profile PROFILE --temp --ttl 30
```

### Encrypted vault with owner custody

Have the owner unlock the chosen vault privately, select **New secret** and **Only me**
and retain the independent passphrase separately from the vault key. A random token works for
systems that accept user-chosen secrets. Obtain service API keys from the service itself.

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
- For a temporary file, use the managed command above or the vault commands below in a separate terminal. Give the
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
