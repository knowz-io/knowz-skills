# Enterprise Compliance

> **Beta.** Off by default.

KnowzCode can check your organization's own rules during a run. You write the rules in markdown, list them in a manifest, and mark each one blocking or advisory. A blocking violation stops the gate until it is resolved.

Examples are security rules, API conventions, code quality patterns, and accessibility standards.

## Set it up

**1. Create the folder.** Run setup, choose merge if the project is already set up, and answer yes to enterprise compliance:

```text
/knowzcode:setup
```

This creates `knowzcode/enterprise/` in your project.

**2. Write a guideline.** Copy `knowzcode/enterprise/templates/guideline-template.md` to `knowzcode/enterprise/guidelines/custom/your-rule.md` and fill it in. The [format](#guideline-format) is below.

The `security.md` that setup creates is a placeholder. It has no rules in it. For a starting set, copy the [full security guideline](https://github.com/knowz-io/knowz-skills/blob/main/plugins/knowzcode/knowzcode/enterprise/guidelines/security.md) over it and edit it to match your policy.

**3. Turn it on.** Make two changes in `knowzcode/enterprise/compliance_manifest.md`:

- Add your file to the Active Guidelines table with `Active` set to `true`. Every guideline that ships is set to `false`.
- Set `compliance_enabled: true`.

**4. Check that it loads.**

```text
/knowzcode:audit compliance
```

The report names the guidelines it checked. If yours is missing, look at the manifest row and the file name.

## Folder layout

```text
knowzcode/enterprise/
  compliance_manifest.md      on/off switch, active guidelines, settings
  compliance_status.md        history of compliance results
  guidelines/
    security.md               placeholder, no rules
    code-quality.md           starter template
    design.md                 starter template
    custom/                   your guidelines
  templates/
    guideline-template.md     copy this to start a new one
```

## Guideline format

A guideline is a markdown file with a short header and one or more requirements. Each requirement lists ARC criteria, the specific conditions KnowzCode checks in your code.

```markdown
---
guideline_id: CUSTOM-001
name: "API documentation"
enforcement: blocking
applies_to: both
priority: high
---

### CUSTOM-API-01: All endpoints have OpenAPI docs

**Requirement:** Every new HTTP endpoint MUST have an OpenAPI operation entry.

**Applies To:** both

**Severity:** high

**ARC Verification:**
- ARC_CUSTOM_API_01a: Verify each new route appears in the OpenAPI spec
- ARC_CUSTOM_API_01b: Verify request and response schemas are defined
```

| Field | Values |
|-------|--------|
| `enforcement` | `blocking` stops the gate. `advisory` is reported, and the run continues |
| `applies_to` | `spec` is checked at gate 2. `implementation` is checked at gate 3. `both` is checked at each |

Requirement IDs use hyphens (`CUSTOM-API-01`). ARC IDs use underscores (`ARC_CUSTOM_API_01a`). Files that hold only template comments are skipped, so an unfilled template reports nothing.

## What happens in a run

Compliance is active when `compliance_enabled` is `true` and at least one active guideline has content. In the Full tier, a read-only agent named `enterprise-enforcer` then takes part:

| Point in the run | What it does |
|------------------|--------------|
| Start | Loads the active guidelines and reports which ones apply |
| Before gate 2 | Lists the criteria each spec must include. A missing blocking criterion stops gate 2 |
| Build | Returns guidance for the code that a rule covers |
| Before gate 3 | Checks the changed files, reports how many criteria are met, and passes or blocks |
| Finish | The result is added to `compliance_status.md` |

A block also stops an [autonomous run](./workflow-reference.md#what-still-stops-an-autonomous-run).

**Light runs have no separate compliance check.** The agent applies the rules to its own work. If you have blocking rules, pass `--tier full` so the enforcer runs.

With `--no-enterprise-enforcer`, the reviewer and the other agents in the run check the rules instead. On Codex there is no separate enforcer, and the main agent does this work under the same settings.

## Settings

All settings are in the manifest.

| Setting | Default | Effect |
|---------|---------|--------|
| `compliance_enabled` | `false` | Turns compliance on |
| `skip_empty_guidelines` | `true` | Skips files that hold only template comments |
| `include_in_audit` | `true` | Includes compliance in a full `/knowzcode:audit`. An explicit `/knowzcode:audit compliance` always runs |
| `require_signoff_for_finalization` | `false` | Blocks the final commit until blocking violations are resolved |
| `show_advisory_issues` | `true` | Shows advisory findings in reports. Blocking findings always show |
| `mcp_compliance_enabled` | `false` | Uses Knowz vaults for rules and audit history |
| `compliance_vault_id` | empty | Vault that holds your standards |
| `audit_trail_vault_id` | empty | Vault that receives audit history |
| `guideline_knowledge_ids` | empty list | Specific Knowz entries to enforce |
| `guideline_vault_sources` | empty list | Vaults to search for rules |
| `pull_standards_at_start` | `true` | Loads vault standards when a run starts |
| `push_audit_results` | `true` | Saves review results to the vault |
| `push_completion_records` | `true` | Saves a record of each finished Workstream to the vault |
| `preserve_guideline_provenance` | `true` | Records which vault and entry each rule came from |

The last four apply only when `mcp_compliance_enabled` is `true`.

## Other places to keep rules

- **One file.** Put a small set of rules in `knowzcode/enterprise.md`.
- **A Knowz vault.** Set `mcp_compliance_enabled: true`, then set `compliance_vault_id`, `guideline_vault_sources`, or `guideline_knowledge_ids`. Every project that points at the vault then shares one set of rules. A vault entry that does not say how strict it is counts as advisory.

With `--no-mcp`, or when the vault cannot be reached, vault rules are not loaded. KnowzCode says so at the next gate and does not count them as met.

## Use in CI

`/knowzcode:audit compliance` is read-only and reports in text. It does not set an exit code, so a pipeline has to read the report and decide whether to fail. Treat it as a review aid, and keep deterministic checks, such as linters and security scanners, as the hard gate.

## See also

- [Compliance manifest](../knowzcode/enterprise/compliance_manifest.md)
- [Guideline template](../knowzcode/enterprise/templates/guideline-template.md)
- [enterprise-enforcer agent](../agents/enterprise-enforcer.md)

The white-label file `enterprise.json` is a separate feature. It changes brand names, not rules.
