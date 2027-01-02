# Privacy Policy

Last updated 2 January 2027

This policy covers the Knowz plugins, skills, and helpers in this repository (including Claude Code, Codex, Gemini, Antigravity, Cursor, and MCP-served skill packages) and the Knowz services they can connect to, operated by **Rapid Venture Group LLC** ("**RVG**", "**Knowz**", "**we**", or "**us**").

The full hosted Knowz Platform legal suite is published at:

- Privacy Policy: https://knowz.io/privacy
- Terms of Service: https://knowz.io/terms
- End-User License Agreement (EULA): https://knowz.io/eula

## Data Collection

The plugins include local instructions and an optional coding lookup helper. They do not collect data on their own and they do not send conversation data anywhere unless a user explicitly configures or invokes a workflow that connects to an external service.

When enabled for a vault, coding lookup uses the Knowz CLI. Local mode searches the profile's SQLite store. Live and hybrid modes send short search terms and the vault ID to the configured Knowz endpoint. The helper returns matching snippets to the coding assistant.

Hybrid project preferences live under the CLI configuration directory, keyed by checkout path hash. With separate agent permission, installed Knowz skills can send short terms through that project route and show scoped excerpts to the coding model. `--fallback none` keeps those queries local while still contacting Knowz to synchronize text. Use `--cache-only` for zero network from the CLI. Explicit live lookups and independent configured routes have their own permissions. Use `knowz hybrid disable --clear` to remove the preference and the snapshot shared by projects on that account and vault. Expiry alone leaves files on disk.

Unified mode is a separate opt-in. The CLI can send a miss to that same vault online and download its text into owner-only plaintext SQLite under the CLI configuration directory. This snapshot can lag edits or revocations by up to five minutes. Expiry stops reads and leaves the file on disk. Remove it before changing credentials with `knowz sync cache --clear --profile <profile> --vault <id>`. Unified lookup never pushes local edits or installs a hook.

For task lookups, reviewed mode reads selected synchronized records offline. Checked mode requests those specific IDs through the configured CLI profile and compares the live records against the approved digest. Successful lookups share the selected titles, IDs and full text with the coding model. The separate refresh command requires explicit permission to store the entire selected vault locally, including decrypted content where applicable. Refresh does not grant approval to share new content.

With explicit approval, the optional session hook shares selected local record titles, IDs and content with the coding model at session start. The approval file in `~/.knowz-guidance` holds the project path, profile, vault, item IDs, digest, verification mode, a hash of the local store path and timestamp. Approval expires after seven days. Run the guidance helper's `forget` command from the project root to remove it. Revoking server access may leave local copies intact. Keep this off for material that requires live permission checks.

The optional project memory watcher reads a selected folder on this machine. Its separate SQLite ledger under `~/.knowz/memory-watch` retains filenames, hashes and operational state after stopping. The watcher does not upload notes. Showing a selected note to the assistant puts its text in the assistant session. Saving knowledge from it requires a separate approved write.

When users configure or use the Knowz MCP server or CLI, Knowz may receive:

- Account registration details such as name, email address, and password.
- Knowledge content that the user chooses to save, upload, import, search, or query.
- Vault metadata, tags, topics, and usage metadata needed to provide search, Q&A, and synchronization features.
- Technical logs needed for reliability, security, abuse prevention, and support.

KnowzCode stores workflow state in local project files by default. It only sends data to Knowz when the user has configured Knowz and chooses a workflow that writes or queries vault knowledge. Telemetry workflows only connect to user-configured providers such as Sentry or Azure Application Insights.

## Hosted Knowz Cloud MCP, CLI & API Data Boundaries

Individual strictly local operations—such as a `--cache-only` search, a local memory-watcher scan, or reading local KnowzCode workflow files—do not themselves transmit data to Rapid Venture Group LLC servers. Local SQLite storage and disabling cloud sync or remote MCP do not suppress independent configured network routes (such as explicit live lookups, vault refreshes, hosted AI or licensing checks, or user-configured telemetry providers). The hosted data provisions below apply **only** to traffic, API/MCP requests, and interactions transmitted to RVG-hosted Knowz services, in alignment with https://knowz.io/privacy, https://knowz.io/terms, and https://knowz.io/eula.

### Hosted Service Data (Internal Operational Use Only)

When you connect to RVG-hosted Knowz services via the MCP server, CLI, or API, RVG processes operational **Service Data**, including API/MCP/CLI request logs, diagnostic and error telemetry, latency and performance metrics, rate-limiting records, authentication and workspace routing logs, and entitlement/billing records. Hosted Service Data is used strictly **internally** by Rapid Venture Group LLC and its authorized service providers to operate, secure, debug, enforce quotas and entitlements, prevent abuse, and improve Knowz. RVG does **not** sell or commercialize raw Service Data.

### RVG-Owned Aggregated and De-Identified Data

From hosted Service Data, RVG may generate **Aggregated and De-Identified Data**—operational, reliability, and feature-usage metrics that satisfy both the exclusion list and statutory de-identification standard below. Every Aggregated and De-Identified Data output and derivative is **strictly stripped of** Customer Content, vault knowledge items, vault metadata and identifiers, all Secrets, credentials, and private keys (whether encrypted, managed, or unmanaged), source code snippets, prompts, transcripts, and personal, household, or organization identifiers, and **cannot reasonably be used to infer information about, or otherwise be linked to**, any particular consumer, household, team, or organization.

- **Non-Reidentification Shield (Cal. Civ. Code § 1798.140(m) / CPRA):** Rapid Venture Group LLC takes reasonable measures to ensure Aggregated and De-Identified Data cannot be associated with a consumer or household, publicly commits to maintain and use it exclusively in de-identified form, enforces technical safeguards and business processes prohibiting re-identification and inadvertent release, makes no attempt to re-identify the information (except solely to determine whether our de-identification processes satisfy applicable statutory requirements), and contractually obligates every downstream recipient (including in any onward transfers) to comply with **all provisions of Cal. Civ. Code § 1798.140(m)** and equivalent statutory safeguards.
- **Perpetual Ownership & Survival:** Subject to the exclusions and de-identification standard above, Rapid Venture Group LLC holds sole, exclusive, worldwide, perpetual, irrevocable ownership of Aggregated and De-Identified Data and non-personal analytics, benchmarks, heuristics, or derivative insights built therefrom. Both RVG's ownership and the non-reidentification, downstream-flow-down, and content-exclusion obligations above expressly survive account closure, plugin or CLI uninstallation, subscription termination, and deletion of personal data or Customer Content, for as long as RVG or any recipient retains the data.
- **Zero Selling & No Cross-Context Behavioral Advertising:** RVG does not sell personal information or Customer Content and does not share personal information for cross-context behavioral advertising.

### Feedback Firewall

Voluntary product feedback, feature suggestions, or bug reports submitted to RVG may be used to improve Knowz and its plugins without restriction or obligation. Any Feedback license **strictly excludes** Customer Content, vault contents, Secrets and credentials, private keys, and proprietary source code. Do not paste secrets, credentials, or confidential vault content into issue reports or support emails.

## Usage And Storage

Knowz uses submitted data to provide the requested service: account access, vault storage, semantic search, AI-assisted tagging and summaries, MCP tool responses, troubleshooting, and security monitoring.

Knowledge content is stored in the user's Knowz account or organization. Local workflow files created by KnowzCode remain in the user's project unless the user separately saves them to Knowz.

## Third-Party Sharing

Knowz does not sell personal information or user knowledge content. Knowz may share limited data with service providers that are necessary to operate the service, such as cloud hosting, storage, logging, monitoring, email delivery, support tooling, and AI processing providers. These providers process data only for the service functions they support.

Knowz may disclose data when required by law, to protect the service and users, or as part of a qualifying merger, acquisition, spin-off, or asset transfer (`Cal. Civ. Code § 1798.140(ad)(2)(C)`) subject to binding successor confidentiality, purpose limitation, continued prohibition on independent commercialization of identifiable Service Data, and continued adherence to the non-reidentification and content firewalls above.

## AI Processing

Knowz uses AI features for semantic search, summaries, tags, chat, and related knowledge operations. User knowledge content is processed to provide those features. Knowz does not use user knowledge content to train third-party AI models.

## GDPR / UK GDPR Lawful Bases & Right to Object (Article 21)

For users in the European Economic Area (EEA) and the United Kingdom interacting with RVG-hosted Knowz services (and extended voluntarily to users in Switzerland alongside applicable Swiss Federal Act on Data Protection rights), RVG processes personal data under: performance of a contract (**Article 6(1)(b)**) to deliver requested accounts, sync, CLI, and MCP services; compliance with legal obligations (**Article 6(1)(c)**); consent (**Article 6(1)(a)**) where explicitly requested; and legitimate interests (**Article 6(1)(f)**) to maintain security, reliability, crash diagnostics, abuse prevention, service improvement, and generation of irreversible Aggregated and De-Identified Data strictly stripped of Customer Content and personal identifiers.

### Right to Object (GDPR / UK GDPR Article 21)

If you are located in the EEA or the United Kingdom (or Switzerland, where we extend equivalent rights), you have the right to object at any time, on grounds relating to your particular situation, to RVG's processing of your personal data based on **Legitimate Interests (Article 6(1)(f))**, including any related profiling. Where you object to processing for direct marketing, including related profiling, we will cease processing your personal data for those purposes without exception. You may submit an objection (or exercise any other GDPR/UK GDPR, Swiss, or U.S. state privacy right) through any reasonable channel, including by emailing `support@rapidventure.io` (for example, with the optional subject line "GDPR Article 21 Objection — Knowz"). We will only request additional information to verify your identity where we have reasonable doubt concerning the requester's identity (GDPR Article 12(6)). For Article 21(1) legitimate-interest objections, RVG will cease processing the affected personal data for the objected purpose unless we demonstrate compelling legitimate grounds that override your interests, rights, and freedoms, or the processing is necessary for the establishment, exercise, or defense of legal claims. Irreversible Aggregated and De-Identified Data generated prior to an objection is no longer personal data and cannot be linked back to you. You also retain the right to lodge a complaint with your local data protection supervisory authority.

## Data Retention

Knowz retains account and knowledge data while the account is active or as needed to provide the service. Users may delete knowledge content. When an account is deleted, Knowz deletes or anonymizes personal information within a reasonable timeframe unless retention is required for legal, security, or operational reasons.

Local files created by the plugins are retained only in the user's own project or user configuration until the user removes them.

## Security

Knowz uses HTTPS for service communication and supports OAuth or bearer-token authentication for MCP access. Users should prefer local or user-scoped credentials and avoid committing personal API keys to project repositories.

Report security concerns to support@knowz.io or support@rapidventure.io.

## Operator & Contact

- **Operator:** Rapid Venture Group LLC
- **Address:** 333 S. Garland Ave, Floor 13, Orlando, FL 32801, United States
- **Privacy, Legal & Support Email:** support@rapidventure.io (product/security support: support@knowz.io)
- **Telephone:** +1 352-234-4522
- **Hosted Legal Suite:** https://knowz.io/privacy · https://knowz.io/terms · https://knowz.io/eula
