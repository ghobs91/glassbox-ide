# Glassbox — Fork Divergence Tracker

This document tracks every intentional departure from the upstream `microsoft/vscode`
repository. It is the authoritative reference for managing upstream merges.

**Rules:**
- Every time a file from `src/vs/` is modified, add an entry here.
- Every time a build script, configuration, or branding file is changed, add an entry.
- Review this document before every upstream merge to anticipate conflicts.
- After each upstream merge, update the "Last Synced" column.

---

## Divergence Legend

| Change Type | Description |
|---|---|
| **brand** | Naming, icons, about dialog, splash screen changes |
| **config** | product.json, build configuration, registry endpoints |
| **telemetry** | Removal or replacement of telemetry/crash reporting |
| **layout** | Workbench layout defaults (not structural changes to layout engine) |
| **registration** | New view containers, editor panes, panel views registered |
| **scaffold** | New directories/files that don't exist upstream |
| **build** | Build script modifications |
| **removal** | Features or integrations removed from upstream |

---

## Tracked Divergences

| # | File / Directory | Change Type | Description | Upstream Sync Risk | Last Synced |
|---|---|---|---|---|---|
| 1 | `product.json` | config | Rebrand to Glassbox: nameShort, nameLong, applicationName, dataFolderName. Replace extensionsGallery with Open VSX endpoint. Remove telemetry endpoints, crash reporter URL, Microsoft auth providers. | **Medium** — Microsoft updates this file frequently. Managed via `product.glassbox.json` overlay applied at build time. | Not yet synced |
| 2 | `product.json` | telemetry | Set `enableTelemetry: false`. Remove `serviceMachineIdResource`, `telemetryEndpoint`, `crashReporter` entries. | **Low** — boolean flag; overlay handles it. | Not yet synced |
| 3 | `product.json` | removal | Remove `github.copilot` and `github.copilot-chat` from `builtInExtensions`. Remove Microsoft auth provider configuration. | **Low** — additive upstream changes won't conflict with removals. | Not yet synced |
| 4 | `/src/glassbox/` | scaffold | Entire Glassbox domain, services, adapters, state, and workbench integration layer. This directory does not exist upstream, so it will never conflict. | **None** | N/A |
| 5 | Build scripts (TBD) | build | Modify Gulp/esbuild configuration to include `/src/glassbox/` in compilation. Add `product.glassbox.json` overlay step. Output binary as `glassbox` instead of `code`. | **Medium** — build scripts change upstream. Keep modifications minimal and isolated. | Not yet synced |
| 6 | Workbench defaults | layout | Override default settings: panel position → right, panel default visibility → true, sidebar auto-hide → false. Register Glassbox view containers and editor panes. | **Low** — these are default value overrides, not structural changes. | Not yet synced |
| 7 | Application icons | brand | Replace VS Code icons with Glassbox branding in `resources/` directory. | **Low** — icon files are binary; merge just takes ours. | Not yet synced |
| 8 | Window title / About | brand | Update window title template and About dialog to show Glassbox branding. | **Low** — localized string changes. | Not yet synced |

---

## Files NOT Modified (by design)

These upstream files are explicitly preserved without modification to maintain
extension compatibility and minimize merge friction:

| File | Reason for Preservation |
|---|---|
| `src/vs/workbench/browser/layout.ts` | Core layout engine. Glassbox layout achieved via registration, not mutation. |
| `src/vs/workbench/common/editor.ts` | Editor model. Glassbox surfaces use EditorPane subclasses, not editor model changes. |
| `src/vs/workbench/browser/parts/activitybar/` | Activity bar rendering. Glassbox nav items use standard ViewContainer registration. |
| `src/vs/workbench/browser/parts/panel/panelPart.ts` | Panel behavior. Glassbox changes panel defaults, not panel implementation. |
| `src/vs/workbench/browser/parts/sidebar/` | Sidebar implementation. Glassbox overrides default settings only. |
| `src/vs/workbench/api/` | Extension API surface. Must remain 100% compatible. |
| `src/vs/platform/extensionManagement/` | Extension management. Open VSX is configured via product.json, not code changes. |

---

## Upstream Merge Checklist

Before merging an upstream release:

1. [ ] Read upstream release notes for breaking changes
2. [ ] Check this document for files likely to conflict
3. [ ] Run `git merge upstream/main --no-commit` to preview conflicts
4. [ ] Resolve conflicts, preserving Glassbox changes where intentional
5. [ ] Re-apply `product.glassbox.json` overlay if `product.json` conflicted
6. [ ] Run full build to confirm compilation
7. [ ] Run Glassbox domain tests (`/src/glassbox/domain/__tests__/`)
8. [ ] Run extension compatibility smoke tests
9. [ ] Update "Last Synced" column in this document
10. [ ] Commit with message: `merge: upstream vscode <tag>`

---

## Notes

- The `product.glassbox.json` overlay strategy means the upstream `product.json`
  can be accepted as-is during merges, then our overlay is re-applied at build time.
  This eliminates the most common merge conflict source.

- All Glassbox code in `/src/glassbox/` is unreachable from upstream, so it
  can never conflict. This is the primary architectural defense against merge pain.

- If an upstream change adds new registration points or APIs that Glassbox should
  use, add a new entry to this document and update the relevant adapter/registration
  code in `/src/glassbox/workbench/`.
