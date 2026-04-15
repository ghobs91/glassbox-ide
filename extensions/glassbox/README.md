# Glassbox IDE

AI-native IDE built on VS Code — specs, system map, security console,
transparency, and agent oversight as coequal surfaces alongside the code editor.

## What Is Glassbox?

Glassbox replaces the editor-centric IDE model with five coequal surfaces:

| Surface | Purpose |
|---------|---------|
| **Spec Workspace** | Structured specs that define what is to be built |
| **System Map** | Live architecture visualization from static analysis |
| **Review Desk** | Semantic diff review tied to spec, architecture, and security |
| **Security Console** | Persistent, always-visible security posture dashboard |
| **Agent Task Queue** | Formal task delegation and oversight for AI agents |

The code editor remains but is one surface among five. Every AI action is
explainable (glass-box reasoning), every merge requires human review, and
security posture is always visible.

## Architecture

```
Workbench  →  Views  →  State  →  Services  →  Providers  →  Adapters
                                                                 │
                                              ┌──────────────────┤
                                              ▼                  ▼
                                           Mock             Real (Phase 9+)
                                         adapters       OpenAI, Anthropic,
                                                       Ollama, Copilot,
                                                       Semgrep, OSV
```

All Glassbox code lives in `/src/glassbox/` — a directory that does not exist
in upstream VS Code, so it never conflicts during upstream merges.

See [docs/architecture.md](docs/architecture.md) for the full architecture document.

## Quick Start

### Prerequisites

- **Node.js** ≥ 22 (tested on 25.x)
- **npm** (ships with Node.js)

### Install & Verify

```bash
git clone https://github.com/ghobs91/glassbox.git
cd glassbox
npm install
npm run check    # typecheck + run all tests
```

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm test` | Run all tests (Node.js native test runner) |
| `npm run typecheck` | TypeScript type-check without emitting |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run clean` | Remove `dist/` |
| `npm run check` | Typecheck + test in one command |
| `npm run demo` | Run the interactive demo |
| `npm run overlay` | Apply `product.glassbox.json` on top of upstream `product.json` |

### Project Structure

```
src/glassbox/
├── domain/       # Pure domain models — zero VS Code imports
├── services/     # Business logic (spec, security, agent, review, map, transparency)
├── adapters/     # Provider implementations (mock + real)
├── state/        # Observable state store
├── workbench/    # VS Code workbench integration (views, panes, commands)
└── utils/        # Shared utilities
```

## AI Provider Support

Glassbox routes LLM requests by task type (code generation, security analysis,
review summarization, etc.) to a configurable provider:

| Provider | Type | Status |
|----------|------|--------|
| OpenAI | Cloud LLM | ✅ Adapter complete |
| Anthropic | Cloud LLM | ✅ Adapter complete |
| Ollama | Local LLM | ✅ Adapter complete |
| GitHub Copilot | Cloud LLM | ✅ Adapter complete |
| Semgrep | Local SAST | ✅ Adapter complete |
| OSV | Dependency scan | ✅ Adapter complete |
| Mock (all providers) | Development/testing | ✅ Ships by default |

Zero runtime dependencies — all adapters use Node.js built-in `fetch` and
`child_process`.

## Security

- API keys stored via VS Code `SecretStorage` — never in plaintext settings
- All LLM adapters use injectable `fetchFn` for testability and audit
- Semgrep adapter uses `execFile` (not `exec`) — no shell injection
- Human review gate before any merge; agents cannot push directly
- Security Console is always visible — not an opt-in afterthought

## Fork Strategy

Glassbox is compiled from source from an MIT-licensed VS Code fork.

| Aspect | Approach |
|--------|----------|
| Extension compatibility | Full — all VS Code extensions work |
| Extension marketplace | Open VSX (vendor-neutral) |
| Telemetry | Disabled; opt-in only (future) |
| Copilot | Replaced by Glassbox AI layer |
| Upstream sync | Monthly merge; `product.glassbox.json` overlay avoids conflicts |
| Divergence tracking | [docs/fork-divergence.md](docs/fork-divergence.md) |

## Documentation

- [Architecture](docs/architecture.md) — full design document
- [Fork Divergence](docs/fork-divergence.md) — upstream change tracker
- [Marketplace](docs/marketplace.md) — Open VSX strategy & extension availability
- [Contributing](CONTRIBUTING.md) — development workflow & conventions

## Development Phases

| Phase | Focus | Status |
|-------|-------|--------|
| 0 | Fork foundation & scaffold | ✅ Complete |
| 1 | Domain models, providers, state store | ✅ Complete |
| 2 | Workbench layout integration | ✅ Complete |
| 3 | Spec Workspace | ✅ Complete |
| 4 | Security Console MVP | ✅ Complete |
| 5 | Transparency Panel | ✅ Complete |
| 6 | Agent Task Queue | ✅ Complete |
| 7 | System Map | ✅ Complete |
| 8 | Review Desk | ✅ Complete |
| 9 | Real integrations (LLM, SAST, deps) | ✅ Complete |
| 10 | Distribution & docs | ✅ Complete |

## License

[GPL-3.0](LICENSE)
