# Glassbox IDE — Architecture Document

## 1. Overview

Glassbox is an AI-native IDE forked from the MIT-licensed `microsoft/vscode` repository.
It is compiled from source — not an extension — giving full workbench-level control over
layout, surfaces, lifecycle, and AI integration.

Glassbox replaces the editor-centric IDE model with five coequal surfaces:

1. **Spec Workspace** — structured specs that define what is to be built
2. **System Map** — live architecture visualization derived from static analysis
3. **Code Review Desk** — semantic diff review tied to spec, architecture, and security
4. **Security Console** — persistent, always-visible security posture dashboard
5. **Agent Task Queue** — formal task delegation and oversight for AI agents

The code editor remains but is one surface among five, no longer the center of gravity.

### Design Principles

- **Spec-to-code traceability** as the organizing principle
- **Security posture as a permanent first-class surface**, not an afterthought
- **Glass-box reasoning** — no black-box AI actions; every change is explainable
- **Architecture-level understanding** as a default view, not a plugin
- **Human control gates** at every critical stage (no auto-merge, mandatory review)
- **Upstream mergeability** — minimize VS Code workbench mutations, track all divergence

---

## 2. Fork Strategy

### Base Repository

- **Source:** `https://github.com/microsoft/vscode` (MIT license)
- **Build toolchain:** Node.js, Yarn, Electron, esbuild, Gulp
- **Target platforms:** macOS, Linux, Windows

### What Is Removed

| Component | Reason |
|---|---|
| Microsoft telemetry endpoints | Privacy; replaced with opt-in analytics (future) |
| Microsoft crash reporting | Replaced with Glassbox-owned error reporting (future) |
| Microsoft authentication providers | Replaced with Glassbox auth layer (future) |
| GitHub Copilot integration | Replaced with Glassbox AI layer |
| VS Code Marketplace configuration | Replaced with Open VSX |

### What Is Preserved

- Full VS Code extension API compatibility (extensions must continue to work)
- All core editor functionality (Monaco, language services, debugging, terminals)
- Source control integration (Git)
- Extension host and webview infrastructure
- Settings, keybindings, and configuration system

### Upstream Sync Strategy

1. Track upstream `microsoft/vscode` as a remote (`upstream`)
2. Periodically merge upstream tags (monthly or per release)
3. All Glassbox-specific changes are tracked in `FORK_DIVERGENCE.md`
4. Glassbox domain logic lives in `/extensions/glassbox/src/glassbox/` — a directory that does
   not exist upstream, so it never conflicts
5. Workbench changes are minimized via injection/registration, not direct mutation
6. `product.json` changes are managed via a build-time overlay (`product.glassbox.json`)

### Repository Structure

Glassbox is a **single repository** — the VS Code fork itself. There is no separate
Glassbox repo. All Glassbox code lives under `extensions/glassbox/` inside the fork:

```
vscode/                          # The fork (origin → ghobs91/glassbox)
├── product.json                 # Glassbox-branded (via overlay)
├── product.glassbox.json        # Overlay source of truth
├── extensions/
│   └── glassbox/                # All Glassbox-specific code
│       ├── package.json         # Extension manifest
│       ├── tsconfig.json        # Build config (extends VS Code base)
│       ├── tsconfig.test.json   # Standalone test runner config
│       ├── src/
│       │   ├── main.ts          # Extension entry point
│       │   └── glassbox/        # Domain, services, adapters, workbench
│       ├── docs/                # Architecture, fork divergence, marketplace
│       ├── scripts/             # Overlay helpers
│       └── resources/           # Icons, assets
├── src/                         # VS Code core (upstream)
├── scripts/                     # VS Code build scripts
└── ...
```

Git remotes:
- `origin` → `https://github.com/ghobs91/glassbox.git`
- `upstream` → `https://github.com/microsoft/vscode.git`

---

## 3. Workbench Layout

### VS Code Default Layout

```
┌───────────┬──────────────┬──────────────────┬──────────────┐
│ Activity  │   Primary    │                  │  Secondary   │
│   Bar     │   Sidebar    │  Editor Groups   │   Sidebar    │
│           │              │                  │              │
├───────────┴──────────────┼──────────────────┴──────────────┤
│                          │     Panel / Terminal            │
└──────────────────────────┴────────────────────────────────┘
```

### Glassbox Layout

```
┌───────────┬──────────────┬──────────────────┬──────────────┐
│ Nav Rail  │   Context    │                  │    Live      │
│           │   Column     │   Focus Area     │   Console    │
│           │              │                  │              │
│  Spec     │  (active     │  (editor, spec,  │  Security    │
│  Map      │   surface    │   map, review —  │  Transparency│
│  Review   │   detail)    │   one owns       │  Agent Log   │
│  Security │              │   focus)         │  Terminal    │
│  Agents   │              │                  │  Output      │
│  Files    │              │                  │              │
│  Search   │              │                  │              │
│  SCM      │              │                  │              │
│  Settings │              │                  │              │
└───────────┴──────────────┴──────────────────┴──────────────┘
```

### Implementation Strategy

The layout is implemented by **mapping Glassbox concepts onto existing VS Code parts**:

| Glassbox Concept | VS Code Part | Implementation |
|---|---|---|
| Nav Rail | Activity Bar | Register Glassbox view containers via `ViewContainersRegistry`. Reorder entries via product configuration. Keep the Activity Bar part intact. |
| Context Column | Primary Sidebar | Standard sidebar. Glassbox views register as sidebar views. Override default visibility settings. |
| Focus Area | Editor Groups | Standard editor area. Spec editor, System Map, Review Desk register as `EditorPane` subclasses (like Settings Editor or Welcome tab). |
| Live Console | Panel (bottom/right) | Move panel to right position by default. Register Security, Transparency, Agent Log as panel views. Set Security as default active tab. Override auto-hide to `false`. |

**This means zero structural changes to `layout.ts`.** We achieve the Glassbox layout
entirely through configuration, registration, and default overrides.

### Part-Specific Details

#### Nav Rail (Activity Bar)

New view containers are registered in the standard way:

```
ViewContainersRegistry.registerViewContainer({
  id: 'glassbox.spec',
  title: 'Spec Workspace',
  icon: specIcon,
  order: 0
}, ViewContainerLocation.Sidebar);
```

Default order: Spec, System Map, Review Desk, Security, Agent Queue, Files, Search, SCM, Settings.

The existing Activity Bar rendering is used. We change the icon set and ordering
via product defaults — not by modifying the Activity Bar part code.

#### Context Column (Primary Sidebar)

Each nav rail entry has a single, focused tree view registered in the sidebar.
Detail views (risk delta, checklists, agent logs) are **not** duplicated here —
they live in the Live Console panels or editor panes where they have room to
render rich content.

- Spec Explorer (tree view: specs grouped by status)
- System Map Navigator (tree view: modules, services, dependencies)
- Review Queue (tree view: pending reviews — checklist lives in Review Desk pane)
- Security Summary (tree view: findings by severity — risk delta lives in Security panel)
- Agent Tasks (tree view: tasks by status — agent log lives in Agent Log panel)

#### Focus Area (Editor Groups)

Custom `EditorPane` subclasses:

| Pane | Content |
|---|---|
| `SpecEditorPane` | Structured spec editor (markdown + schema fields) |
| `SystemMapPane` | Graph visualization (webview with D3/Cytoscape) |
| `ReviewDeskPane` | Semantic diff + checklist + sign-off |
| `SecurityDetailPane` | Finding detail with remediation guidance |
| `TransparencyPane` | AI reasoning chain for selected code/diff |

These are opened like any editor tab. The engineer controls which surface has focus.

#### Live Console (Panel)

Panel is repositioned to the right side by default. Registered panel views:

| Tab | Content |
|---|---|
| Security | Live findings dashboard, risk delta, trend indicator |
| Transparency | Current AI reasoning chain and explanation |
| Agent Log | Live agent action trace |
| Terminal | Standard integrated terminal |
| Output | Standard output channel |

Security tab is the default active tab.

---

## 4. Layer Diagram

```
┌─────────────────────────────────────────────────────────┐
│                   Glassbox Workbench                    │
│    (Nav Rail, Context Column, Focus Area, Live Console) │
├─────────────────────────────────────────────────────────┤
│                   Glassbox Views                        │
│    (Webview panels, EditorPanes, TreeViews)             │
├─────────────────────────────────────────────────────────┤
│               Glassbox State (Observable)               │
│    (specs, tasks, findings, map, reviews, transparency) │
├─────────────────────────────────────────────────────────┤
│                  Glassbox Services                      │
│   (SpecService, SecurityService, AgentService, etc.)    │
├─────────────────────────────────────────────────────────┤
│           Glassbox Provider Interfaces                  │
│   (ILLMProvider, ISecurityScanProvider, IGitProvider…)  │
├─────────────────────────────────────────────────────────┤
│                  Glassbox Adapters                      │
│   (MockLLM, MockSecurity, Semgrep, OpenAI, Ollama…)    │
├─────────────────────────────────────────────────────────┤
│                   VS Code Core                          │
│   (Monaco Editor, Extension Host, Terminal, Git, DI)    │
└─────────────────────────────────────────────────────────┘
```

Dependency rule: arrows point **downward only**. Upper layers import from lower
layers. `/extensions/glassbox/src/glassbox/domain/` has **zero** VS Code imports.

---

## 5. Source Code Organization

```
/extensions/glassbox/src/glassbox/
├── domain/                  # Pure domain models — no VS Code imports
│   ├── models.ts            # All TypeScript interfaces
│   ├── providers.ts         # All provider interface definitions
│   ├── enums.ts             # Shared enumerations
│   └── __tests__/           # Domain model unit tests
│
├── services/                # Business logic orchestrating domain + providers
│   ├── specService.ts
│   ├── securityService.ts
│   ├── agentService.ts
│   ├── reviewService.ts
│   ├── systemMapService.ts
│   ├── transparencyService.ts
│   └── llmRouter.ts         # Routes LLM calls to configured provider per task type
│
├── adapters/                # Provider implementations
│   ├── mock/                # Mock implementations (ship first)
│   │   ├── mockLLMProvider.ts
│   │   ├── mockSecurityScanProvider.ts
│   │   ├── mockDependencyScanProvider.ts
│   │   ├── mockCodeAnalysisProvider.ts
│   │   ├── mockGitProvider.ts
│   │   ├── mockSpecProvider.ts
│   │   └── mockAgentOrchestrator.ts
│   ├── openai/              # OpenAI-compatible LLM adapter (Phase 9)
│   ├── anthropic/           # Anthropic adapter (Phase 9)
│   ├── ollama/              # Local Ollama adapter (Phase 9)
│   ├── copilot/             # GitHub Copilot adapter (Phase 9)
│   ├── semgrep/             # Semgrep SAST adapter (Phase 9)
│   └── osv/                 # OSV dependency scan adapter (Phase 9)
│
├── state/                   # Observable state management
│   └── store.ts             # Central state store
│
├── workbench/               # VS Code workbench integration layer
│   ├── contributions.ts     # Registers all Glassbox view containers, panes, panels
│   ├── panes/               # EditorPane subclasses
│   └── views/               # TreeView and webview-based sidebar/panel views
│
├── views/                   # Webview panel UI (HTML/CSS/JS rendered inside webviews)
│   ├── securityDashboard/
│   ├── specEditor/
│   ├── systemMap/
│   ├── reviewDesk/
│   ├── agentQueue/
│   └── transparencyPanel/
│
└── utils/                   # Shared utility functions
```

### Dependency Rules

| Module | May Import From |
|---|---|
| `domain/` | Standard library only. No VS Code, no Node.js-specific APIs. |
| `services/` | `domain/`, standard library |
| `adapters/` | `domain/`, external SDKs, Node.js APIs |
| `state/` | `domain/` |
| `workbench/` | `domain/`, `services/`, `state/`, VS Code APIs |
| `views/` | `domain/`, `state/` (via message passing to webviews) |
| `utils/` | Standard library only |

---

## 6. Provider / Adapter Model

Every external integration is abstracted behind an interface in `domain/providers.ts`.

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────┐
│  Service     │────▶│  Provider        │◀────│  Adapter     │
│  (business   │     │  Interface       │     │  (concrete   │
│   logic)     │     │  (domain/)       │     │   impl)      │
└──────────────┘     └──────────────────┘     └──────────────┘
                           ▲
                           │
                     ┌─────┴──────┐
                     │  Mock      │
                     │  Adapter   │
                     └────────────┘
```

### Provider Interfaces

| Interface | Responsibility |
|---|---|
| `ILLMProvider` | Text generation, code explanation, summarization, analysis |
| `ICodeAnalysisProvider` | Call graph, data flow, dependency impact analysis |
| `ISecurityScanProvider` | SAST findings: categories, severity, CWE mapping |
| `IDependencyScanProvider` | CVE lookup, license issues, update risk assessment |
| `IGitProvider` | Diff, blame, branch metadata, commit history |
| `ISpecProvider` | Spec CRUD, search, indexing |
| `IAgentOrchestrator` | Task dispatch, result collection, interruption |

### Mock-First Philosophy

Every provider ships with a `Mock*Provider` that:
- Returns realistic but synthetic data
- Has configurable latency to simulate real integrations
- Covers all interface methods
- Is used in development and testing before real adapters exist

---

## 7. State Model

State is managed via a lightweight observable store (no Redux, no heavy framework).

### Architecture

```typescript
// Simplified observable pattern
interface Observable<T> {
  get(): T;
  set(value: T): void;
  subscribe(listener: (value: T) => void): Disposable;
}
```

### State Slices

| Slice | Type | Updated By |
|---|---|---|
| `currentSpec` | `Spec \| null` | SpecService |
| `specs` | `Spec[]` | SpecService |
| `agentTasks` | `AgentTask[]` | AgentService |
| `securityFindings` | `SecurityFinding[]` | SecurityService |
| `riskDelta` | `RiskDelta` | SecurityService |
| `systemMap` | `SystemMap` | SystemMapService |
| `reviewItems` | `ReviewItem[]` | ReviewService |
| `transparencyLog` | `CodeExplanation[]` | TransparencyService |
| `providerStatuses` | `Map<string, ProviderStatus>` | All Services |

### Data Flow

```
User Action / File Save / Agent Result
         │
         ▼
    Service Layer (orchestrates business logic)
         │
         ▼
    State Store (observable, typed slices)
         │
         ▼
    Workbench Views (subscribe to state changes, re-render)
```

Views are subscribers. They do **not** own state or mutate it directly.

---

## 8. AI Layer Design

### LLM Router

The AI layer is owned by Glassbox, not by a third-party extension. A model
router dispatches requests to the appropriate provider based on task type.

```
┌─────────────────────┐
│    LLM Router       │
│  (llmRouter.ts)     │
├─────────────────────┤
│ Task Type → Provider│
│ mapping from config │
└───┬───┬───┬───┬───┬─────┘
    │   │   │   │   │
    ▼   ▼   ▼   ▼   ▼
  OpenAI  Anthropic  Ollama  Copilot  Mock
```

### Task Type Routing

| Task Type | Description | Default Provider |
|---|---|---|
| `spec-analysis` | Analyze spec for completeness, conflicts | Configurable |
| `code-generation` | Generate code from spec + context | Configurable |
| `code-explanation` | Explain existing code, execution paths | Configurable |
| `security-analysis` | Identify security concerns in code | Configurable |
| `review-summarization` | Summarize diff for review | Configurable |
| `architecture-analysis` | Analyze dependencies and structure | Configurable |

### Configuration

```json
{
  "glassbox.ai.providers": {
    "openai": {
      "apiBase": "https://api.openai.com/v1",
      "model": "gpt-4o",
      "apiKeyRef": "glassbox.secrets.openai"
    },
    "anthropic": {
      "apiBase": "https://api.anthropic.com",
      "model": "claude-sonnet-4-20250514",
      "apiKeyRef": "glassbox.secrets.anthropic"
    },
    "ollama": {
      "apiBase": "http://localhost:11434",
      "model": "codellama"
    },
    "copilot": {
      "githubTokenRef": "glassbox.secrets.github",
      "model": "gpt-4o"
    }
  },
  "glassbox.ai.routing": {
    "code-generation": "anthropic",
    "code-explanation": "openai",
    "security-analysis": "anthropic",
    "spec-analysis": "openai",
    "review-summarization": "openai",
    "architecture-analysis": "ollama"
  }
}
```

API keys are stored using VS Code's `SecretStorage` API — never in plaintext settings.

---

## 9. Extension Compatibility

### Guarantee

All VS Code extensions that use the public extension API must continue to work.
This means:

- The extension host is unmodified
- `vscode.d.ts` API surface is preserved
- Extensions can register activity bar items (they appear in the Nav Rail)
- Extensions can register sidebar views (they appear in the Context Column)
- Extensions can register panel views (they appear in the Live Console)
- Webview API is unchanged
- Language server protocol support is unchanged

### Extension Registry

- Primary: Open VSX (`https://open-vsx.org/vscode/gallery`)
- `product.json` is configured to point to Open VSX
- Users can add additional registries in settings

### Known Limitations vs VS Code Marketplace

Extensions NOT available on Open VSX (proprietary):
- GitHub Copilot (replaced by Glassbox AI layer)
- Microsoft C# Dev Kit (open-source C# extension available)
- Microsoft Python Pylance (open-source Pyright available)
- Remote Development extensions (open-source alternatives exist)

Most popular open-source extensions ARE available:
ESLint, Prettier, GitLens, Docker, Go, Rust Analyzer, Python, Java, etc.

---

## 10. Security Architecture

### Threat Model for Glassbox Itself

| Threat | Mitigation |
|---|---|
| Malicious extension code execution | Standard VS Code extension sandbox; no changes |
| LLM prompt injection via code context | Sanitize code context before sending to LLM; never execute LLM output without review |
| Secrets leaked to LLM provider | API keys use SecretStorage; user can configure which files are never sent to LLM |
| Supply chain attack via dependencies | Pin all dependencies; dependency scan on every build |
| Agent takes destructive action | Human review gate before any merge; agent cannot push directly |

### Security Console Architecture

The Security Console aggregates findings from multiple providers:

```
┌─────────────┐  ┌──────────────┐  ┌──────────────┐
│ Semgrep     │  │ Dependabot/  │  │ Custom Rules │
│ / CodeQL    │  │ OSV          │  │              │
└──────┬──────┘  └──────┬───────┘  └──────┬───────┘
       │                │                  │
       ▼                ▼                  ▼
┌──────────────────────────────────────────────────┐
│            SecurityService                       │
│  (normalize, deduplicate, track risk delta)      │
└──────────────────────┬───────────────────────────┘
                       │
                       ▼
              ┌────────────────┐
              │  State Store   │
              │  (findings[])  │
              └───────┬────────┘
                      │
                      ▼
         ┌────────────────────────┐
         │  Security Dashboard    │
         │  (Live Console tab)    │
         └────────────────────────┘
```

---

## 11. Phased Roadmap Summary

| Phase | Focus | Key Deliverable |
|---|---|---|
| 0 | Fork foundation | Clean fork, rebrand, Open VSX, scaffold |
| 1 | Domain & state | TypeScript models, provider interfaces, mock providers, state store, tests |
| 2 | Workbench layout | Nav Rail, Live Console, Context Column via registration |
| 3 | Spec Workspace | Spec schema, explorer, editor, templates |
| 4 | Security Console MVP | Dashboard, mock findings, filters, risk delta |
| 5 | Transparency Panel | Code explanation, diff annotation, data flow |
| 6 | Agent Task Queue | Task model, dispatch UI, agent log |
| 7 | System Map | Graph model, static analysis, visual graph |
| 8 | Review Desk | Semantic diff, checklist, sign-off |
| 9 | Real integrations | LLM providers, SAST, dependency scan, agent orchestrator |
| 10 | Distribution | Installer, auto-update, docs, contribution guide |
