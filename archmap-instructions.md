# archmap — Project Instructions

You are helping build archmap, an open-source CLI developer tool. Here is everything decided so far. This is the single source of truth for the project. Anything not listed here is undecided.

## What archmap Is

A CLI tool that analyzes any codebase using tree-sitter AST parsing (not just file trees or READMEs) and generates an interactive, self-contained HTML report containing multiple architecture diagram layers. It runs locally, produces a single HTML file plus an agent-readable markdown summary, and requires no server, account, or API keys for core features.

The core thesis: developers (especially those using AI to write code) need a way to see what their codebase looks like structurally. Existing tools either only read file trees (GitDiagram), send raw code to an LLM (Swark), or are paid SaaS products (CodeSee, CodeViz). archmap goes deeper by parsing actual code, producing multiple diagram types, emitting an AI-agent-readable architecture summary, and remaining free and open source.

## Repository

github.com/MisbahAN/archmap

## Tech Stack

- Language: TypeScript / Node.js
- Package manager: pnpm
- Monorepo tooling: Turborepo
- AST parsing: tree-sitter (via node bindings) — this is what GitHub uses internally
- Diagram rendering: Mermaid.js (embedded in the HTML report)
- CLI framework: TBD (likely Commander.js or similar)
- Build: tsup or similar for bundling
- License: MIT

## Monorepo Structure

```
archmap/
├── packages/
│   ├── core/                  # Analysis engine (published as @archmap/core)
│   │   ├── src/
│   │   │   ├── parsers/       # tree-sitter parsers per language
│   │   │   │   ├── typescript.ts
│   │   │   │   ├── python.ts
│   │   │   │   ├── go.ts
│   │   │   │   ├── csharp.ts
│   │   │   │   ├── cpp.ts
│   │   │   │   └── java.ts
│   │   │   ├── extractors/    # Extract patterns from AST
│   │   │   │   ├── imports.ts
│   │   │   │   ├── routes.ts
│   │   │   │   ├── models.ts
│   │   │   │   ├── functions.ts
│   │   │   │   └── config.ts
│   │   │   ├── graph/         # Dependency/architecture graph
│   │   │   │   ├── builder.ts
│   │   │   │   ├── types.ts
│   │   │   │   └── diff.ts    # Snapshot comparison (v0.3)
│   │   │   ├── renderers/     # Output format generators
│   │   │   │   ├── mermaid.ts
│   │   │   │   ├── json.ts
│   │   │   │   ├── markdown.ts  # Emits archmap.md (agent-readable summary)
│   │   │   │   └── html.ts      # Injects data into report template
│   │   │   ├── ai/            # Optional AI layer (v0.2)
│   │   │   │   ├── providers/
│   │   │   │   │   ├── claude.ts
│   │   │   │   │   ├── openai.ts
│   │   │   │   │   ├── ollama.ts
│   │   │   │   │   └── copilot.ts
│   │   │   │   ├── summarizer.ts
│   │   │   │   └── chat.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── cli/                   # CLI wrapper (published as archmap)
│   │   ├── src/
│   │   │   ├── commands/
│   │   │   │   ├── analyze.ts     # Main command
│   │   │   │   ├── snapshot.ts    # v0.3
│   │   │   │   ├── diff.ts       # v0.3
│   │   │   │   └── chat.ts       # v0.2
│   │   │   └── index.ts
│   │   └── package.json
│   ├── vscode/                # VS Code extension (v0.5)
│   │   └── ...
│   └── github-action/         # GitHub Action (v0.4)
│       ├── action.yml
│       └── ...
├── templates/
│   └── report.html            # HTML report template (from Claude Design)
├── website/                   # Landing page for archmap.dev (deferred)
│   └── index.html
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

## v1 (v0.1.0) — What We're Building Now

This is the first shippable release. Scope:

### Core CLI

- Run `npx archmap` (or `archmap` if installed globally) in a project directory
- Scans all source files in the directory (respects `.gitignore`)
- Parses code using tree-sitter AST parsing
- Extracts: file dependencies/imports, exported functions/classes, API routes, database models/schemas, config patterns
- Builds an internal dependency graph
- Generates four Mermaid.js diagrams from the graph:
  - System architecture — high-level module/service relationships (flowchart TB)
  - Data flow — how data moves through the system (sequence diagram, one per detected entry point)
  - Schema / ERD — database models and relationships (erDiagram)
  - API surface — all detected routes with methods, handlers, validation (rendered as HTML table, not Mermaid)
- Injects diagrams + metadata into the HTML report template
- Emits three artifacts in the project root:
  - `archmap-report.html` — self-contained interactive HTML report for humans
  - `archmap.md` — agent-readable architecture summary for AI coding assistants (Cursor, Claude Code, Copilot, etc.), safe to commit to the repo
  - `archmap-report.json` — raw analysis graph, source of truth
- Prints all three file paths so the user can open/commit them

### The archmap.md Artifact (Agent-Readable Summary)

This is a first-class output, not an afterthought. The goal: when an AI coding assistant lands in a repo that has `archmap.md` in the root, it immediately understands the architecture without having to grep through the codebase.

Structure:

- Headline summary (1–2 sentences, what this codebase is)
- Stats block (files, modules, routes, models, dependencies)
- System architecture section with a Mermaid fenced code block (agents like Claude Code and Cursor render these natively)
- Data flow section with Mermaid sequence diagrams for each detected entry point
- Schema/ERD section with a Mermaid erDiagram fenced block
- API surface as a markdown table (method, path, handler, auth, validation)
- Key files list with their roles (entry, route, service, model, etc.)
- Dependencies grouped by production / dev
- Footer line: `generated by archmap vX.Y.Z at {{TIMESTAMP}}`

Generated from the same analysis data that feeds the HTML and JSON — no duplicated logic, just a different renderer. This is one of archmap's core differentiators and should be emphasized in the README and on the eventual landing page: "drop `archmap.md` in your repo and your AI coding assistant instantly understands your architecture."

### Language Support (v0.1)

- Full extraction: TypeScript, JavaScript (imports, exports, classes, functions, Express/Fastify/Next.js routes, Prisma/Drizzle/TypeORM models, Zod schemas)
- Basic extraction (file dependencies only): Python, Go, C#, C++, Java
- Architecture supports adding deeper extraction for any language via new extractor modules

### HTML Report (designed by Claude Design)

- Light mode and dark mode, both first-class; toggle in top bar, respects `prefers-color-scheme`, persists in `localStorage`
- Aesthetic: minimal, typography-forward, generous whitespace (Linear / Supermemory / Cluely / Vercel docs / Raycast inspired) — not dense enterprise-dashboard
- Purple (#6c5ce7) primary accent, used sparingly
- Sticky top bar: archmap wordmark + version, project name, quiet metadata, theme toggle, Export JSON button, copyable `$ npx archmap` snippet (no fake Re-scan button — the HTML is static)
- Stats row: plain typographic numbers with small labels, no decorative cards or sparkline bars
- Tab navigation: System architecture, Data flow, Schema/ERD, API surface, Details
- Every panel has bounded max-height with internal scrolling so large repos don't break the layout
- Diagrams have pan/zoom controls (via svg-pan-zoom or similar) and fixed container heights
- Data flow tab has a dropdown selector — real codebases have many entry points, so the user picks which flow to view; CLI populates an array of `{ id, label, mermaidCode, summary }`
- File list, routes table, entities list, and dependencies grid each have search inputs and/or filter chips, client-side
- API surface tab: styled HTML table (not Mermaid) with sticky header, search, and method filter chips
- Details tab: files + entities two-column layout, then dependencies grid below
- Footer: "generated by archmap" + GitHub link + timestamp
- Template uses `{{PLACEHOLDER}}` tokens that the CLI replaces with real data (JSON-shaped placeholders for list data, parsed client-side)
- Only external dependencies: Mermaid.js CDN, svg-pan-zoom CDN (for diagram zoom)
- Mermaid re-initialized on theme toggle so diagram colors track the active mode

### CLI Output UX

```
$ npx archmap

  archmap v0.1.0

  Scanning ./src ...
  ✓ 47 files found
  ✓ AST parsed (tree-sitter)
  ✓ Extracted 14 routes, 6 models, 23 dependencies
  ✓ Generated 4 diagram layers

  Report:   ./archmap-report.html
  Summary:  ./archmap.md
  JSON:     ./archmap-report.json

  Open: file:///Users/dev/project/archmap-report.html
```

### What v0.1 Does NOT Include

- No AI features (no `--ai` flag, no chat, no LLM-generated summaries)
- No VS Code extension
- No GitHub Action
- No watch mode or live reload
- No GitHub URL input (local directories only)
- No hosted web version
- No npm publishing yet (local development only)

## Version Roadmap

### v0.2 — AI Layer

- `--ai` flag enables AI-powered features
- AI architecture summary injected into the HTML report (appears as a special card in each tab) and into `archmap.md` as an additional section at the top
- AI provider selection: Claude (recommended), OpenAI, Ollama (local/free)
- User provides API key via CLI flag (`--api-key`) or environment variable
- HTML report gets a settings panel for API key input + provider selection
- `archmap chat` command: interactive terminal Q&A about the architecture
  - Read-only: answers questions about the architecture, does NOT modify code
  - Uses the analysis graph as context for the LLM
- "Coming soon" badges in v0.1 report become functional

### v0.3 — Drift Detection

- `archmap snapshot` saves current architecture graph as JSON file (`.archmap/snapshots/`)
- `archmap diff` compares two snapshots and outputs changes:
  - New/removed files, modules, routes, models
  - Changed dependencies and data flows
  - Before/after Mermaid diagrams
- Diff output in terminal (colored) and as a markdown file
- Foundation for the GitHub Action

### v0.4 — GitHub Action

- `archmap-action` GitHub Action
- Runs on pull requests
- Compares PR branch architecture against main branch snapshot
- Posts a PR comment with:
  - Summary of architectural changes
  - Before/after diagrams (rendered as Mermaid in markdown, or as uploaded images)
  - List of new/removed/changed entities
- Optionally commits an updated `archmap.md` back to the PR so the agent-readable summary stays fresh
- Configuration via `.archmap.yml` in repo root

### v0.5 — VS Code Extension

- Wraps `@archmap/core`
- Shows diagrams in a VS Code webview panel
- Integrates with GitHub Copilot via VS Code Language Model API (like Swark does)
  - No API key needed — uses the user's existing Copilot subscription
  - Privacy: code is only shared with Copilot, no other providers
- Command palette: "archmap: Generate Architecture Diagram"
- Diagram updates when files are saved (optional)

### Future (unversioned, ideas to evaluate)

- Watch mode: `archmap --watch` runs a tiny local dev server, re-analyzes on file changes, hot-reloads the report in browser
- GitHub URL input: `archmap https://github.com/user/repo` clones and analyzes
- Deeper language support: Rust, Ruby, PHP, Kotlin, Swift
- archmap.dev website: marketing landing page with demo, deployed to Vercel
  - Should use same design language as the report
  - Needs screenshots/previews of the actual report
  - Comparison table: archmap vs GitDiagram vs Swark
  - Terminal mock showing CLI output
  - "Star on GitHub" CTA
- Interactive web demo where visitors can paste a GitHub URL and see a generated report (would need a backend/serverless function)
- Integration with Eraser, Notion, or other documentation tools

## Competitor Landscape

### GitDiagram (primary competitor)

- 15,200 GitHub stars, 250,000+ users
- Web app: paste GitHub URL, get a Mermaid diagram
- Uses GPT-5-family models to analyze file tree + README (NOT actual code)
- Produces one flat system architecture diagram
- Built with Next.js + FastAPI + PostgreSQL
- Limitation: only analyzes file trees and READMEs, never parses actual code content

### Swark

- 1,600 GitHub stars
- VS Code extension integrated with GitHub Copilot
- Sends actual code files to Copilot LLM, gets back Mermaid diagram
- Produces one flat architecture diagram
- Limitation: single diagram, no persistence, no diffing, relies entirely on LLM

### CodeViz

- Paid SaaS product
- Analyzes codebases across languages, builds architecture model
- Has "Monitor" feature to keep diagrams updated
- Every element links back to source code
- Limitation: not open source, costs money

### CodeCharta

- Open source, uses 3D city metaphor for code visualization
- Focused on code quality metrics (complexity, technical debt), not architecture diagrams
- Different use case than archmap

### Eraser / DiagramGPT

- Paid product with free tier
- "Eraserbot" scans Git repos and generates diagrams from prompts
- Has "Monitor" feature for keeping diagrams current
- Limitation: not open source, prompt-based (not automatic)

## archmap's Differentiators (What to Emphasize)

- Parses actual code with tree-sitter AST, not just file trees
- Multiple diagram layers (arch + data flow + schema + API surface), not one flat diagram
- Emits `archmap.md` — an agent-readable architecture summary that AI coding assistants (Cursor, Claude Code, Copilot) pick up automatically when committed to a repo. No competitor does this.
- Works on local codebases, not just GitHub URLs
- Self-contained HTML report with light/dark mode, no server needed
- Drift detection and CI/CD integration (v0.3–0.4)
- AI is optional enhancement, not a requirement — core tool works without it
- Free, open source, MIT licensed
- Multi-language support via tree-sitter grammars

## Design & Branding Decisions

- Name: archmap
- Accent color: Purple #6c5ce7 (used sparingly, not on every surface)
- Aesthetic: Minimal, typography-forward, generous whitespace — inspired by Linear, Supermemory, Cluely, Vercel docs, Raycast. Both light and dark mode are first-class.
- Typography: Monospace for code/technical (JetBrains Mono or similar), clean sans-serif for body (Inter or DM Sans or similar)
- No gradients, glassmorphism, neon, glow, or AI-slop aesthetics
- Logo: Text-based, monospace, with purple accent. No icon for now.

## Key Technical Decisions & Rationale

- **tree-sitter over regex/custom parsers:** Industry standard (used by GitHub, Neovim, Zed), supports every major language, produces proper ASTs, fast C-based parsing with Node bindings
- **Mermaid.js over D3/custom SVG:** Industry standard for diagrams-as-code, renders everywhere (GitHub markdown, Notion, docs, Claude Code, Cursor), users can copy and paste the diagram source
- **Self-contained HTML over web app:** No server costs, no auth, works offline, shareable as a file, can be committed to repo as documentation
- **archmap.md as a first-class output:** Markdown with Mermaid fenced blocks is the lingua franca of AI coding assistants. Emitting it means archmap is useful not just to humans opening the HTML report but to every agent working in the repo. Costs almost nothing to generate since the data is already there, and creates a differentiator no competitor has.
- **Monorepo over separate repos:** Core engine shared across CLI, VS Code extension, and GitHub Action. One place to update logic.
- **TypeScript over Go/Rust:** Faster to ship, mature ecosystem for AST tooling, npm distribution is trivial, same language as many target codebases

## Communication Style for This Project

- When writing code: use clean TypeScript with proper types, no `any`, meaningful variable names
- When explaining: be direct, use concrete examples, assume backend/infra engineering knowledge
- When making architecture decisions: explain the tradeoff, not just the choice
- README and docs: developer-focused, concise, show terminal output examples
- Commit messages: conventional commits (`feat:`, `fix:`, `docs:`, `chore:`)
- Don't over-engineer. Ship the simplest version that works, then iterate.

## Files in This Project

- The Claude Design prompts document (for generating HTML report template and landing page)
- The HTML report template (once generated by Claude Design, add it here)
- Any architecture docs, RFCs, or technical specs we create
