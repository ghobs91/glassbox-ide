# Contributing to Glassbox

## Prerequisites

- **Node.js** ≥ 22
- **npm** (ships with Node.js)
- **Git**

## Setup

```bash
git clone https://github.com/ghobs91/glassbox.git
cd glassbox
npm install
npm run check   # must pass before any PR
```

## Project Layout

All Glassbox source lives in `src/glassbox/` — a directory that does not exist
in upstream VS Code. This isolation is intentional: it eliminates merge
conflicts when pulling upstream changes.

```
src/glassbox/
├── domain/       Pure domain models — zero VS Code imports
├── services/     Business logic services
├── adapters/     Provider implementations (mock + real)
├── state/        Observable state store
├── workbench/    VS Code workbench integration
└── utils/        Shared utilities
```

## Code Style

- **TypeScript** — strict mode, `noUncheckedIndexedAccess` enabled
- **ESM** — `"type": "module"` throughout
- **Imports** — all relative imports use `.ts` extensions
- **No runtime dependencies** — only `devDependencies` in package.json
- **No `any`** — use `unknown` + narrowing instead
- **Injectable side-effects** — adapters accept `fetchFn`, `execFn`, etc. for
  testability

## Testing

Tests use Node.js native test runner (`node:test` + `node:assert`).

```bash
npm test                    # run all tests
npm run typecheck           # type-check only
npm run check               # both
```

Every module has co-located tests in a `__tests__/` directory:

```
src/glassbox/services/spec-service.ts
src/glassbox/services/__tests__/spec-service.test.ts
```

### Test Conventions

- One `describe` block per module, `it` blocks per behavior
- Mock adapters for unit tests — real adapters only in integration tests
- No network calls in CI — all adapters use injectable functions
- Tests must pass before any PR is merged

## Commit Conventions

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(scope): short description

- Bullet points describing deliverables
- Another deliverable
```

Common scopes: `domain`, `services`, `adapters`, `workbench`, `state`, `dist`,
`docs`, `security`, `spec`, `agent`, `review`, `map`, `transparency`.

## Pull Request Process

1. Create a feature branch from `main`
2. Make your changes in `src/glassbox/` (or `docs/`, `scripts/`)
3. Ensure `npm run check` passes (typecheck + all tests)
4. Write a clear commit message following the conventions above
5. Open a PR describing what changed and why

## Architecture Decisions

Before proposing a significant change, read:

- [docs/architecture.md](docs/architecture.md) — design principles and layer
  boundaries
- [docs/fork-divergence.md](docs/fork-divergence.md) — what we've changed from
  upstream VS Code

Key principles:

- **Five coequal surfaces** — the editor is not privileged over specs, security,
  review, or agent oversight
- **Provider abstraction** — all external services go through the provider
  interface layer
- **No upstream file edits** — all code goes in `src/glassbox/` or overlay files
- **Human-in-the-loop** — agents propose, humans approve

## License

By contributing to Glassbox you agree that your contributions will be licensed
under the [GPL-3.0](LICENSE) license.
