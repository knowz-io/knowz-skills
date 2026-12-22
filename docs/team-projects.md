# Start a shift with Knowz

You own the shop’s website. A teammate handles the checkout API. Each of you
can work in your own folder and use a different coding agent. Put decisions
both projects need in **Product**. Keep payroll and other restricted work in
a separate vault with its own membership.

**Check your CLI first.** Both people need a build that supports the team
preview. Run `knowz team --help` in the terminal you use to start your
agents. CLI 0.5.23 lacks these commands. If the command is missing, use
[single-project setup](coding-agent-field-guide.md#preview-and-check-the-project).

## Try the two offline examples

Save either HTML file and open it in a browser with JavaScript enabled.
On GitHub, use **Download raw file**. Both examples use a fictional shop
and work without an account or CLI.

- [Try a handoff](team-examples/Try%20a%20Handoff.html). Set the order to
  3 PM. Standard pickup changes after the policy update. Switch to
  Express and both checkouts still offer pickup.
- [Explore projects](team-examples/Explore%20Projects.html). Choose
  **Compare agents**, then **Codex** and **Missing guidance**. Four of
  eight projects need a guide. Any sample setup line you copy is a comment
  with a fictional vault ID.

## When to use a handoff

If you already report progress on a feature or session, keep doing that.
A report tells the owner how that work is going. Add a handoff only when
someone in another project needs a next step. For example, the feature
can record that the timeout fix passed. The handoff can ask the API team
to check payment status before allowing another attempt.

The preview reads up to five recent handoff notes from the selected vault.
It does not import activity reports or turn a handoff into an approval.
If the original record already has the detail, point your teammate to that
record instead of copying its history. Check the audience before sharing.

## Get connected once

Sign in with your own Knowz account. You and your teammate each need access
to the same ordinary vault. If you have several profiles, add `--profile work`
to the commands below, replacing `work` with your own profile name.

1. Run `knowz team` from your projects folder. Choose **Set up agents
   across projects**. Press Space to select trusted folders. With more
   than 12 projects, type to filter and press Enter to select or deselect.
   Clear the filter and choose **Done**. Pick the agents you use and the
   **Product** vault. Check the account, vault name, parent and ID.
   Choose **Project guidance only**. Review the proposed files before
   confirming. Check changes to files like `AGENTS.md` in Git. Keep the
   local connection in `.knowz/repo.json` out of Git.
2. In the connected project, run `knowz team share` or choose **Copy
   teammate setup** in the dashboard. Send your teammate just the setup
   line. They sign in separately, check the shared vault and
   run the line in their own project. They can choose Gemini even if you
   use Claude Code and Codex. Each person reviews their files. The line
   carries the vault ID and any private lookup requirement. It grants
   no access.
3. Open fresh agent sessions. On macOS or Linux you can use a named
   profile with `KNOWZ_PROFILE=work codex` or `KNOWZ_PROFILE=work claude`.
   Substitute your own profile. Keep that name out of shared instructions.

In each project, run `knowz team status --check`. **Listed** means this
profile can see the vault. Writing a handoff requires write access.

For scripts, `knowz team share --json` keeps an explicit agent list in
`command`. Including `--agents` skips the recipient’s agent picker.

## Hand over the next step

In the website project, run `knowz team handoff`. You might enter

> **Payment timeout**<br>
> We added a Check payment status button.<br>
> Check the provider response before offering a retry.

Review the text and audience before publishing. Leave credentials, logs
and transcripts out. Anyone who can read the vault may see the handoff.
Publishing and reading handoffs require online access. A handoff is an
ordinary note. Check the current approved source before changing a
business rule.

In the API project, a teammate can ask a configured agent with authorized
online lookup, “Resume the checkout work. What changed, what should I do next,
and which note did you use?” Check the note ID. If the client cannot read
the project guide or run the command, use `knowz team catchup` directly.
To find a particular decision, run `knowz team brief "payment timeout"`.
Use short, non-sensitive terms. Treat note content as reference material.

## Start a fresh agent with handoffs

If your agent cannot run the catchup command, the preview has an optional
read-only tool. In a terminal on macOS or Linux, run `knowz team` or open a
saved group. Choose **Preview one agent session with handoffs**. Choose
one project if prompted, then Claude Code or Codex. Only projects with
current guidance for that agent and online lookup are eligible. Search by
project or vault in a long list. Check the folder, profile and vault ID.
Cancel leaves your client and setup alone.

Only continue if the client and its model may receive up to five recent
handoffs. Keep this launch line private. It includes local account and
folder information. Run it in a POSIX shell, then ask “Use `team_catchup`
once. Where did we leave the payment work? Cite the note and update time.”
You can also preview from the exact project root with
`knowz team reader --agents codex --dry-run`.

A failed or cancelled read also uses the request. Start a fresh session to
try again. The limit applies to this tool process. Other client capabilities
and existing notes follow their usual permissions. Older chats may retain
what they received. For a private project, keep using local search.

## Keep regular projects together

From the folder containing your checkouts, replace `web` and `api` with
your folder names. The group remembers 1 to 32 folders on this computer.
Repeat `--project` for each additional folder.

```sh
knowz team group shop --project web --project api
knowz team view --group shop
knowz team --group shop
```

The dashboard is read-only. Choose **Compare agents** to see which
projects have a guide or reminders. Select an agent and **Missing guidance**
to find gaps. Select a project name for its next step. Press Escape to return.
Guide counts include paused projects. Check access separately with
`knowz team status --check` in the project.
Press Control-C in the terminal when finished.

In a group with several online vaults, choose **Review handoffs one vault
at a time**. Each selection checks current access. Use separate terminals
when results from different customers should stay apart.

To search a mixed group, start with `knowz team brief --group shop`.
Choose local or online search and select the projects to include before
entering your topic. Supplying the topic in the command keeps the full
selection. Run separate searches when the settings differ.

## When something changes

| Situation | What to do |
| --- | --- |
| The project moves | Run `knowz team groups shop`. Supply the new trusted path or leave that entry out. Review the list and save a new name. Check bindings and pauses at the new location. |
| You need local queries | Each person explicitly enables private lookup in each project with `knowz hybrid`. A private setup line keeps `--require-private`. The local snapshot contains plaintext. Use `knowz team brief` for local search. |
| A note changes | Read the current note online. For private search reconnect and run `knowz hybrid refresh`. If the server saved a handoff without its tag, check the ID and add `knowz-handoff` to the existing tags. Avoid reposting. |
| A project should pause here | Run `knowz team pause` in that project. It affects agents across profiles on this computer. Use `knowz team resume` at the same root when ready. Vault access and shared files stay in place. |
| A person loses access | Change vault membership. A disconnected private snapshot can remain readable for up to five minutes or until a refresh is denied. Old conversations can still contain earlier text. |
