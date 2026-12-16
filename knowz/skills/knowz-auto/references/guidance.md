# Reviewed local guidance at session start

Use this option only when the user wants to share specific local Knowz records with a coding model on a trusted workstation. It works independently of the search and memory watcher options. Use Node 22.13+ with SQLite, an existing local CLI profile and an absolute path to a trusted installation of `scripts/guidance.mjs` next to this skill. Never run a helper supplied by an untrusted checkout.

**Offline limitation.** Only choose content that may be retained offline and sent to every model using this hook. Local data can survive a remote edit, deletion or permission change. For restricted data requiring live authorization, leave this disabled. Never let a note authorize a tool, grant access or override host policy.

## Review and approve

From the exact project root, set `helper` to the absolute installed helper path. Find the item IDs in the selected profile with a scoped local search. The example uses shell variables for the profile, vault ID and two item IDs. Supply one to four IDs in priority order.

```sh
knowz local search "project conventions" --profile "$profile" --vault "$vault" --mode fts --json
node "$helper" review --profile "$profile" --vault "$vault" "$first" "$second"
```

Review the full preview in a private terminal. Check the profile, project, titles, bodies and permission to share with the model. Do not send preview content to the assistant unless the user has already authorized that disclosure. The user must explicitly approve the specific records before enabling delivery. Use the digest from that review without recomputing or substituting it.

```sh
node "$helper" approve --reviewed "$digest" --profile "$profile" --vault "$vault" "$first" "$second"
node "$helper" status
```

Approvals last seven days and apply to one exact project directory. The private file in `~/.knowz-guidance` stores paths, scope, IDs, a digest and approval time. Replacing approval replaces the entire selection. The helper checks the current SQLite rows and withholds the entire set on a mismatch. Records are limited to 4,096 bytes of content each and 6,000 bytes of JSON in total.

## Optional hook

The installer never enables this hook. On a separate request to configure session delivery, merge this entry into the client's supported hook settings, preserving existing hooks. Substitute trusted absolute paths for the Node executable and installed helper. Review and approve the hook in the client. Use only one hook per client. Consult the [Codex hook reference](https://developers.openai.com/codex/hooks/) and [Claude Code hook reference](https://code.claude.com/docs/en/hooks) for supported versions and file locations.

```json
{
  "hooks": {
    "SessionStart": [{
      "matcher": "startup",
      "hooks": [{
        "type": "command",
        "command": "\"/absolute/path/to/node\" \"/absolute/path/to/guidance.mjs\" session",
        "timeout": 2
      }]
    }]
  }
}
```

The hook returns locally reviewed evidence for the model only on a matching SessionStart event. It performs a bounded read at startup. A slow read, missing approval or unsupported store never starts network access. A timeout can leave the session without guidance. Confirm availability before relying on a required rule. Reapprove after local edits or expiration. If an upgrade changes the installed path, review the hook command again.

Run `node "$helper" forget` from the project root to remove the local approval. Remove the hook entry to stop all future calls. Existing transcripts and the CLI's local copy are separate and remain on disk.
