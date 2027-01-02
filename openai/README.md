# Knowz for the ChatGPT and Codex plugin directory

`openai/knowz` is the package uploaded at https://platform.openai.com/plugins. The directory shows the verified developer identity of the account that uploads it.

Build the ZIP, with `plugin.json` at its root:

```bash
node scripts/build-openai-directory.mjs --out dist/knowz-openai.zip
```

- No scripts, hooks, API keys or secrets skill. OpenAI does not accept fixed tokens for a public server or plugins that handle credentials.
- Test cases live in `plugin.json` under `review.test_cases`: five positive and three negative. The portal shows them read-only. Try each one with the reviewer account before submitting.
- The demo video address is kept in the portal. Reviewer credentials go in the portal under Review information, never here.
- Keep `name` as it is. OpenAI refuses an upload whose name differs from the existing listing; users see `displayName`.
- No `auth` block in `mcp.json`. The listing already has its sign-in settings, and OpenAI refuses a ZIP that repeats them. Change them in the portal.
- Raise `version` in `plugin.json` for every upload.
