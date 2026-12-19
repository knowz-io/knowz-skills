# A08 · Local caller discovery

Use this optional command from a trusted project root, after review of exactly which files may be read. Give it the trusted installed path to callers.mjs, a relative target file, an exported symbol and an explicit list of related source files. Include intermediate re-exports. In a trusted checkout of this repository the following reproduces two sample callers.

```sh
node knowz/skills/knowz-auto/scripts/callers.mjs \
  scripts/decision-lab/cases.mjs consumer \
  scripts/decision-lab/graph.mjs scripts/decision-lab/judge.mjs
node --test scripts/knowz-callers.test.mjs
```

This returns candidate calls in graph.mjs and judge.mjs, plus direct dependencies, a snapshot digest and the resolution version. Each call includes the relative filename and one-based line number. Only the supplied set is examined. Run the command in a separate process off the coding request path. A host can also call `discover(root, file, symbol, otherFiles, expectedSnapshot)` in a worker. The host supplies its own access checks and must separately authorize model sharing of these paths.

Use `--snapshot DIGEST` before the target to reject changes since a prior scan. Sources are reread before returning. No index is persisted. The digest binds file paths and bytes, not identity, permissions or Git ancestry. Revalidate the scope and inspect the source before relying on a candidate. After edits, rebuild without the old digest once the new file set has been approved.

## Boundaries

- Uses the pinned Web Tree-sitter 0.25.10 runtime and JS, TypeScript and TSX grammars in the standard user installation of Knowz CLI 0.5.19. No downloads, network access, repository dependency loading, project execution, filesystem search or SQLite updates. Hosts without these reviewed assets return unavailable. The digest pins must be reviewed before supporting another runtime.
- Supports static ESM calls across local files, renamed imports and exports, namespace calls, default exports, simple star exports and common lexical shadowing. Resolves unambiguous extensionless references and emitted .js or .mjs paths to listed TypeScript sources. Rejects symlinks, hardlinks, hidden paths, parent traversal, dependency directories and unsupported source formats.
- Up to 128 files, 256 KiB per file and 2 MiB total. Re-export traversal is limited to 16 levels. At most 64 call sites and 128 dependency edges. Parsing has a cooperative five-second budget. Hosts must enforce their own process deadline for cancellation or stricter limits.
- Status ok means processing of the named scope succeeded. Partial flags syntax errors, ambiguous re-exports, cycles or output limits. Unavailable, invalid, timeout, stale and unresolved withhold all edges and exit 1. Do not interpret missing evidence as proof that no caller exists.
- This is advisory static evidence. It does not handle arbitrary path mappings, dynamic imports, CommonJS, indirect method dispatch, callback flows, same-file references, .NET or runtime reachability. Names shadowed in complex patterns and sources omitted from the allowlist can affect recall. No compiler-level accuracy or whole-repository coverage is claimed.

## Measured pilot

Against the manually inspected set in [the regression test](../../scripts/knowz-callers.test.mjs) at fe9a243, seven exports across twelve Decision Lab modules produced 21 call sites. Grouping by consumer file and export yielded 18 correct pairs and 59 true negatives, excluding same-file pairs. The existing importIndex control also recovered those same file pairs. There was no measured advantage on that simple JavaScript sample. Separate synthetic fixtures check typed aliases, multi-hop re-exports, TSX namespace calls, shadowing, stale edits, cycles, truncation and path restrictions.

All six tests passed with the pinned CLI present on macOS and Node 26.13.1. Four tests explicitly skip without the parser. That skip is not graph qualification. The sample is much smaller than the planned independent, multi-repository, per-language evaluation. Larger blind comparisons against compiler references and actual repair outcomes remain open.
