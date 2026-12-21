# Privacy Policy

Last updated 17 December 2026

This policy covers the Knowz Claude Code plugins in this repository and the Knowz services they can connect to. The hosted Knowz product privacy page is available at https://knowz.io/privacy.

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

## Usage And Storage

Knowz uses submitted data to provide the requested service: account access, vault storage, semantic search, AI-assisted tagging and summaries, MCP tool responses, troubleshooting, and security monitoring.

Knowledge content is stored in the user's Knowz account or organization. Local workflow files created by KnowzCode remain in the user's project unless the user separately saves them to Knowz.

## Third-Party Sharing

Knowz does not sell user knowledge content. Knowz may share limited data with service providers that are necessary to operate the service, such as cloud hosting, storage, logging, monitoring, email delivery, support tooling, and AI processing providers. These providers process data only for the service functions they support.

Knowz may disclose data when required by law, to protect the service and users, or as part of a business transfer subject to appropriate safeguards.

## AI Processing

Knowz uses AI features for semantic search, summaries, tags, chat, and related knowledge operations. User knowledge content is processed to provide those features. Knowz does not use user knowledge content to train third-party AI models.

## Data Retention

Knowz retains account and knowledge data while the account is active or as needed to provide the service. Users may delete knowledge content. When an account is deleted, Knowz deletes or anonymizes personal information within a reasonable timeframe unless retention is required for legal, security, or operational reasons.

Local files created by the plugins are retained only in the user's own project or user configuration until the user removes them.

## Security

Knowz uses HTTPS for service communication and supports OAuth or bearer-token authentication for MCP access. Users should prefer local or user-scoped credentials and avoid committing personal API keys to project repositories.

Report security concerns to support@knowz.io.

## Contact

Questions about privacy or data handling can be sent to support@knowz.io.
