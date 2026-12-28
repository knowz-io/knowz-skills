# Knowz for the ChatGPT and Codex plugin directory

`openai/knowz` is the package uploaded at https://platform.openai.com/plugins. The directory shows the verified developer identity of the account that uploads it.

Build the ZIP, with `plugin.json` at its root:

```bash
node scripts/build-openai-directory.mjs --out dist/knowz-openai.zip
```

- No scripts, hooks, API keys or secrets skill. OpenAI does not accept fixed tokens for a public server or plugins that handle credentials.
- Test cases and the demo video are kept in the portal. Reviewer credentials go in the portal under Review details, never here.
- Raise `version` in `plugin.json` for every upload.
