# Refreshing the Framework Files — Setup Skill

`/knowzcode:setup --refresh` brings the framework files in a project's `knowzcode/` directory up to the version of the installed plugin. Setup copies those files once, and updating the plugin does not update them, so a project initialized on an old release keeps reading an old `knowzcode_loop.md` while the skills move on. (For a project that has rewritten framework files heavily and wants each difference merged by hand, the `knowzcode:update-coordinator` agent does that instead.)

A refresh replaces framework files only. It does not re-run the setup questions, and it never touches the project's own work or configuration.

## Before copying

1. **Read both versions.** The plugin's is the `version` field of its manifest, `../../../.claude-plugin/plugin.json` from this file's directory; the plugin's framework files are in `../../../knowzcode/`, the directory setup step 3 copies from. The project's version is the content of `knowzcode/.knowzcode-version` (a project with no such file predates the marker: call it `unknown`). If they are equal and no framework file differs from the plugin's copy, report `Framework is current (v{version})` and stop. If the project's version is newer than the plugin's, say that this would be a downgrade, most likely because a teammate has a newer plugin, and stop unless the user confirms; in a non-interactive run, stop.
2. **Check for work in flight.** Find in-flight Workstreams from both places that record them: `knowzcode/journal/*/*/` (a folder with no `arc-completion` or `workgroup-abandoned` shard), and `knowzcode/workgroups/*.md` whose `**Status**` is not `Closed` or `Abandoned`. A lean run has only the second until it finalizes. If any is active, say which, and ask whether to refresh now or after it closes; the loop file it is following would change under it. In a non-interactive run, refresh and name the active Workstream in the report.
3. **List what will change.** Compare each framework file below with the plugin's copy and show three lists: files that differ and will be replaced, files the project lacks and will gain, and files the project has that the plugin no longer ships (these are reported and left in place). Ask once before copying. In a non-interactive run, proceed.

## Framework files (refreshed)

- `.knowzcode-version`
- `knowzcode_loop.md`
- `agent_roles.md`
- `automation_manifest.md`
- `platform_adapters.md`
- `claude_code_execution.md`
- `codex_execution.md`
- `copilot_execution.md`
- `relay_execution.md`
- `context_efficiency.md`
- `context_efficiency_runtime.mjs`
- `contracts/`
- `prompts/`

Inside `contracts/` and `prompts/`, replace the files the plugin ships and leave any other file the project added.

## Project files (never touched)

The one thing a refresh writes outside the framework list is its own backup folder, `workgroups/.refresh-backup/`.

- `specs/`
- `journal/`
- `workgroups/`
- `handoffs/`
- `enterprise/`
- `knowzcode_project.md`
- `knowzcode_architecture.md`
- `knowzcode_orchestration.md`
- `user_preferences.md`
- `environment_context.md`
- `telemetry_config.md`
- `knowzcode_log.md`
- `knowzcode_tracker.md`
- `.gitignore`

`knowzcode_orchestration.md` is the project's configuration. The skills supply a default for every key a file lacks, and they define what existing values mean, so an old configuration file needs no new keys to get current behaviour. If the plugin's copy documents keys the project's file does not have, list their names in the report so the user can add the ones they want.

Anything in `knowzcode/` that is on neither list was put there by the project. Leave it alone.

## Copying

1. **Back up first.** Copy every file that will be replaced to `knowzcode/workgroups/.refresh-backup/{old version}-to-{new version}-{YYYYMMDDTHHMMSSZ}/`, keeping relative paths. `workgroups/` is ignored by git, so the backup stays local. A project may have edited a framework file on purpose, and nothing in the project records which differences are edits and which are age, so the backup is what makes the refresh safe to accept.
2. **Copy** each framework file from the plugin with a file copy (`cp`), never by retyping its content. Write `knowzcode/.knowzcode-version` last, containing the plugin's version, so an interrupted refresh still reads as the old version and can be run again.
3. **Verify.** Each refreshed file is now byte-identical to the plugin's copy, and `git status --short -- knowzcode/` shows changes only in framework files.

Do not commit. The user reviews the diff and commits it, or restores a file from the backup.

## Adapters outside `knowzcode/`

Files that setup generated elsewhere (`CLAUDE.md` and `AGENTS.md` sections, `GEMINI.md`, `.gemini/`, `.agents/skills/`, `.cursor/rules/knowzcode.mdc`, `.github/` prompt files, `.windsurf/rules/knowzcode.md`) are not refreshed, because they often carry the project's own instructions. List the ones that are present. Generated skill and prompt files carry a `Generated by KnowzCode v…` line: report those older than the plugin's version. The `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, Cursor, and Windsurf adapters carry no version: report them as `present, version unknown`. Offer to regenerate with step 8 of setup. Default: leave them.

## Report

```
KnowzCode framework refreshed: v{old} → v{new}

Replaced: {N} files ({names})
Added: {N} files ({names})
No longer shipped, left in place: {names | none}
Backup: knowzcode/workgroups/.refresh-backup/{dir}/
Configuration keys the plugin documents and this project does not set: {names | none}
Adapters: {path — generated by v{x} | path — present, version unknown | none}
Work in flight during the refresh: {WorkstreamIDs | none}

Not touched: specs/, journal/, Workstream files, handoffs/, enterprise/, and the project, architecture, orchestration, and preferences files.
Review with: git diff -- knowzcode/
```
