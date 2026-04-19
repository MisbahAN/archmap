# archmap — Project Instructions

You are helping build archmap, an open-source CLI developer tool. This is the single source of truth for the project. Anything not listed here is undecided and should be raised before acting on it.

## What archmap Is

A CLI tool that analyzes any codebase using tree-sitter AST parsing (not just file trees or READMEs) and generates an interactive, self-contained HTML report containing multiple architecture diagram layers. It runs locally, produces a single HTML file plus an agent-readable markdown summary, and requires no server, account, or API keys for core features.

The core thesis: developers (especially those using AI to write code) need a way to see what their codebase looks like structurally. Existing tools either only read file trees (GitDiagram), send raw code to an LLM (Swark), or are paid SaaS products (CodeSee, CodeViz). archmap goes deeper by parsing actual code, producing multiple diagram types, emitting an AI-agent-readable architecture summary, and remaining free and open source.

## Repository

github.com/MisbahAN/archmap (private during v0.1, flipping to public for v0.2 npm release)

## Tech Stack

- Language: TypeScript (strict, no `any`, `noUncheckedIndexedAccess: true`)
- Runtime: Node.js latest LTS (pinned via `.nvmrc` and `engines` field)
- Module format: ESM only (`"type": "module"` everywhere). No dual CJS/ESM publishing.
- Package manager: pnpm
- Monorepo tooling: Turborepo
- AST parsing: web-tree-sitter (WASM) — no native bindings, zero install-time compilation
- Diagram rendering: Mermaid.js (embedded in HTML report; rendered by agents in `archmap.md`)
- CLI framework: Commander.js
- File walking: globby + ignore
- Terminal links: terminal-link (OSC 8)
- Build: tsup (esbuild-based)
- Lint + format: Biome (single tool, no ESLint, no Prettier)
- Pre-commit: Husky + lint-staged running Biome on staged files
- Versioning + changelogs: Changesets
- Tests: none in v0.1 (deliberately deferred; pnpm-pack smoke test covers end-to-end)
- Landing page: static HTML built in Claude Design, deployed via Vercel's GitHub integration
- License: MIT

## Monorepo Structure

```
archmap/
├── .changeset/
├── .github/
│   └── workflows/
├── .husky/
├── docs/
│   ├── archmap-instructions.md  # This document
│   ├── claude-code-preamble.md  # Pasted at start of every Claude Code session
│   ├── prompts-for-v1.md        # Task-level prompts
│   └── landing-page-prompt.md   # Brief for the Claude Design session
├── packages/
│   ├── core/                  # @archmap/core
│   │   ├── src/
│   │   │   ├── parsers/
│   │   │   ├── extractors/
│   │   │   ├── graph/
│   │   │   ├── renderers/
│   │   │   ├── ai/              # v0.2
│   │   │   └── index.ts
│   │   ├── wasm/                # Bundled tree-sitter grammar WASMs
│   │   ├── package.json
│   │   └── tsup.config.ts
│   ├── cli/                   # archmap
│   │   ├── src/
│   │   │   ├── commands/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsup.config.ts
│   ├── vscode/                # v0.5
│   └── github-action/         # v0.4
├── scripts/
│   ├── smoke-test.sh
│   └── smoke-test.ps1
├── templates/
│   ├── report.html
│   └── styles.css
├── tests/
│   └── fixtures/
│       └── sample-express-app/
├── website/                   # Landing page (built in Claude Design)
│   ├── index.html
│   ├── styles.css (optional)
│   └── README.md
├── .nvmrc
├── .gitignore
├── .coderabbit.yml
├── biome.json
├── turbo.json
├── pnpm-workspace.yaml
├── LICENSE
├── README.md
└── package.json
```

## v0.1 — What We're Building Now

First shippable release. CLI is not published to npm — users run locally from a clone via `pnpm link --global`. The landing page at `archmap.dev` is deployed and live.

### Core CLI

- Run `archmap` in a project directory
- Scans source files respecting `.gitignore`
- Parses with web-tree-sitter
- Extracts imports, exported functions/classes, API routes, database models/schemas, config patterns
- Builds dependency graph (plain JSON, in-memory)
- Generates four diagram layers: system architecture (flowchart TB), data flow (sequence diagrams per entry point), schema/ERD (erDiagram), API surface (HTML table)
- Emits three artifacts in project root:
  - `archmap-report.html` — interactive HTML report
  - `archmap.md` — agent-readable architecture summary
  - `archmap-report.json` — raw graph, source of truth
- Prints file paths; HTML path as clickable `file://` link via OSC 8

### Error Handling

- Parse failure on a file → skip it, print warning (`⚠ skipped: path/to/file.ts (parse error)`), record in `archmap-report.json` under `warnings[]`
- Never bail on whole run for one file failure
- Unsupported language → same: skip + warn

### The archmap.md Artifact

Structure:
- Headline summary (1–2 sentences)
- Stats block
- System architecture — Mermaid fenced block
- Data flow — Mermaid sequence diagrams per entry point
- Schema/ERD — Mermaid erDiagram
- API surface — markdown table
- Key files grouped by role
- Dependencies grouped by production / dev
- Footer: `generated by archmap vX.Y.Z at {{TIMESTAMP}}`

Generated from the same graph as HTML and JSON — no duplicated logic.

### Language Support

- Full extraction: TypeScript, JavaScript (imports, exports, classes, functions, Express/Fastify/Next.js routes, Prisma/Drizzle/TypeORM models, Zod schemas)
- Basic extraction (file dependencies only): Python, Go, C#, C++, Java
- Extensible via new extractor modules per language

### HTML Report

- Light + dark mode first-class, toggle in top bar, respects `prefers-color-scheme`, persists in `localStorage`
- Aesthetic: minimal, typography-forward, generous whitespace (Linear / Supermemory / Cluely / Vercel docs / Raycast)
- Purple `#6c5ce7` accent, used sparingly
- Sticky top bar: wordmark + version, project name, metadata, theme toggle, Export JSON, copyable `$ archmap` snippet
- Stats row: plain typography, no decorative cards
- Tabs: System architecture, Data flow, Schema/ERD, API surface, Details
- Bounded panel heights with internal scrolling
- Pan/zoom on diagrams via `svg-pan-zoom` CDN
- Data flow dropdown populated from `{ id, label, mermaidCode, summary }[]`
- Client-side search + filter chips on file list, routes, entities, deps grid
- API surface: styled HTML table, sticky header, method filter chips
- External runtime deps: Mermaid.js CDN, svg-pan-zoom CDN
- Mermaid re-initialized on theme toggle

### Mermaid Diagram Styling (Default Output Not Acceptable)

- Custom theme per mode keyed to CSS custom properties
- Curved edges: `flowchart.curve: 'basis'`
- Node fill: neutral `--surface` token, never saturated
- Node stroke: 1px, `--border` token
- Font: JetBrains Mono, ~14px
- Generous node padding (~16px)
- Purple `#6c5ce7` only for active/selected/single-emphasis, never default
- Edges: subtle neutral stroke, matching arrowhead
- No gradients, no stacked border+shadow, no rainbow
- Re-initialize with correct theme on every toggle

### Landing Page (archmap.dev)

Static site deployed to Vercel. Shipped in v0.1.

Built in **Claude Design**, not Claude Code. Claude Design handles the SVG animation and motion work better than Claude Code does. `docs/landing-page-prompt.md` (generated by S13) is the ready-to-paste brief for that session.

External resources:
- **`landing-effects`** (github.com/Dhravya/landing-effects) — `createPixelReveal` for the hero canvas. `npm i landing-effects`. Zero deps, framework-agnostic. Used by supermemory.ai.
- **`supermemoryai/skills/svg-animations`** (github.com/supermemoryai/skills) — Claude skill teaching hand-crafted SVG animations (stroke-draw, SMIL, shape morphing, wave, pulsing glows, checkmarks). Installed at Claude Design session start.

Deployment: manual via Vercel dashboard. No `vercel.json`, no CI. Vercel's GitHub integration auto-deploys `main` and preview-deploys every PR.

Sections:
1. Top nav (wordmark, theme toggle, GitHub link)
2. Hero with terminal output mock + pixel-reveal canvas + Install/Star CTAs
3. The problem (two sentences)
4. What archmap does (three columns)
5. The `archmap.md` differentiator (two-column + mock preview) — most important section
6. Comparison table (archmap vs GitDiagram vs Swark vs CodeViz)
7. Installation (v0.1 commands + dimmed v0.2 future)
8. Screenshots (placeholders until real report exists)
9. Footer

Same design language as the HTML report. Light + dark mode both first-class.

**Positioning philosophy** (from Dhravya's supermemory rebuild thread): cohesive positioning > pretty design in early days. Say clearly "here's what archmap does." No marketing speak. State problem, state solution, show output.

### CLI Output UX

```
$ archmap

  archmap v0.1.0

  Scanning ./src ...
  ✓ 47 files found
  ✓ AST parsed (web-tree-sitter)
  ✓ Extracted 14 routes, 6 models, 23 dependencies
  ✓ Generated 4 diagram layers

  Report:   ./archmap-report.html  →  open
  Summary:  ./archmap.md
  JSON:     ./archmap-report.json
```

Where `open` is a clickable `file://` link via OSC 8.

### What v0.1 Does NOT Include

- No AI features
- No VS Code extension
- No GitHub Action
- No watch mode or live reload
- No GitHub URL input (local only)
- No hosted report
- No npm publishing
- No unit tests

## CI/CD

### GitHub Actions Workflows

`.github/workflows/ci.yml` — runs on every PR and push to `main`:

**`lint`** (`ubuntu-latest` only): checkout, setup pnpm (pinned version), setup Node from `.nvmrc`, `pnpm install --frozen-lockfile`, `pnpm biome:check`.

**`build`** (matrix: `ubuntu-latest`, `macos-latest`, `windows-latest`, `fail-fast: false`): same setup, `pnpm typecheck`, `pnpm build`.

**`smoke`** (same OS matrix, added in O6): depends on `build`, runs `scripts/smoke-test.sh` or `.ps1` — packs tarballs, installs them into a throwaway directory, runs the installed CLI against `tests/fixtures/sample-express-app/`, asserts outputs valid.

Workflow-level `concurrency` cancels in-flight runs on new commits to the same branch.

Any failure blocks merge.

`.github/workflows/release.yml` — v0.2 work, not in v0.1.

### Branch Protection (repo settings)

On `main`:
- Require PR before merging.
- Required checks: `lint`, `build (ubuntu-latest)`, `build (macos-latest)`, `build (windows-latest)`, `smoke (ubuntu-latest)`, `smoke (macos-latest)`, `smoke (windows-latest)`, CodeRabbit (once repo is public).
- Require branches up to date before merge.
- No force pushes. No deletions. Include administrators.

Direct commits to `main` blocked. Everything through PR.

### CodeRabbit

Free for public repos. If archmap stays private during v0.1, CodeRabbit doesn't run — but `.coderabbit.yml` is committed and ready for when the repo flips public.

Config tuned for senior-FAANG-engineer review focused on architectural quality, not style nits (Biome handles style). Priorities: reusable patterns, code smells, inconsistencies, deprecated APIs, architectural drift, inconsistencies with `docs/archmap-instructions.md`.

CodeRabbit approval required for merge once active. Fallback if noisy: self-hosted Qodo Merge.

## Pre-Commit Hooks

`.husky/pre-commit` runs `pnpm lint-staged`. Biome runs on staged `.ts/.tsx/.js/.jsx/.json` files only. Unfixable issues block the commit. Auto-fixable issues are fixed in-place and re-staged.

Commit messages not enforced by tooling. Claude Code and Cursor sessions use Conventional Commits by convention (`feat:`, `fix:`, `docs:`, `chore:`). Misbah writes whatever he wants in his own commits.

## Versioning (Changesets)

Every PR changing user-facing behavior includes a changeset. `pnpm changeset` prompts for packages changed, patch/minor/major, and changelog text.

v0.2+ release flow:
1. Changesets accumulate on `main` as PRs merge.
2. Changesets GitHub Action opens a "Version Packages" PR bumping versions and updating changelogs.
3. Merging that PR triggers npm publish via the release workflow.

In v0.1 no publishing happens, but changesets still get written.

## Branching

All work on feature branches. No direct commits to `main`.

Naming:
- `feature/short-description` — new functionality
- `bug/short-description` — bug fixes
- `chore/short-description` — tooling, dependencies, config
- `docs/short-description` — README, instructions, comments

Keep branches small. One branch per PR, one PR per ticket.

### Worktrees

Use git worktrees to run multiple Claude Code sessions simultaneously on independent branches:

```sh
git worktree add ../archmap-wt/feature-xyz -b feature/xyz
cd ../archmap-wt/feature-xyz
claude
```

Parallelize only tasks touching different files. Serialize tasks touching the same file. Remove worktree after merge: `git worktree remove ../archmap-wt/feature-xyz`.

### Branch Discipline for AI Agents

Enforced by `docs/claude-code-preamble.md`. Every session:

1. Verify `git config user.name` and `git config user.email` match Misbah's identity. Commits never attributed to Claude.
2. Run `git branch --show-current`. If `main` or doesn't match prompt's specified branch, stop.
3. Stay on specified branch. Never cross-cut scope.
4. One PR per branch. Stop at PR open.
5. Commit messages: Conventional Commits, 5–10 words, under 72 chars, subject-line only, no body.
6. PR body: `Closes #N` on its own line (from the ticket line in the session prompt), then 3–8 sentence explanation.
7. Verify `biome:check`, `typecheck`, `build` pass before pushing.
8. Default: Claude Code opens the PR via `gh pr create`. Misbah merges. Claude Code never merges.

## Project Management

Tracked in GitHub Projects v2: `archmap v0.1` board with three columns (`Todo`, `In Progress`, `Done`) and the `v0.1.0` milestone.

- Board auto-adds issues with milestone `v0.1.0` to `Todo`.
- Issue closed → `Done`.
- PR merged → linked issue moves to `Done` + auto-closes (triggered by `Closes #N` in PR body).

The 22 issues for v0.1 are created by the H0 bootstrap task (see `docs/prompts-for-v1.md` § SESSION 0). The board and milestone must be created manually in the GitHub UI before H0 runs.

Every PR body must include `Closes #N` on its own line. The ticket number comes from the `Ticket:` line at the top of each Claude Code session prompt (see `docs/claude-code-preamble.md`).

## Deployment

### Why Not Docker

Docker is not used for distribution. Every major npm CLI (TypeScript, Vite, ESLint, Prettier, Turborepo) ships pure npm. For a tool that analyzes the user's own source code, Docker would be hostile (mounting repos, file ownership, network permissions).

"Works on my machine" is prevented by:
1. `engines` field in `package.json`
2. `pnpm install --frozen-lockfile` in CI
3. OS matrix in CI (Ubuntu + macOS + Windows)
4. pnpm-pack smoke test — pack + install + run against fixture per OS
5. `"files"` allowlist in each `package.json`
6. WASM-based tree-sitter (no native compilation)

### v0.1

No npm publishing. Users clone, `pnpm install && pnpm build && pnpm link --global`.

Landing page deployed at `archmap.dev` via Vercel.

### v0.2

Publish `@archmap/core` and `archmap` to npm. Automated by a release workflow triggered by Changesets. Users can `npx archmap` with no clone.

Repo flips from private to public at this point so CodeRabbit activates and the package is discoverable.

### v0.3

Same as v0.2. New commands ship in same packages.

### v0.4

Publish `packages/github-action/` to GitHub Marketplace.

### v0.5

Publish `packages/vscode/` to VS Code Marketplace and Open VSX.

### AI Provider API Keys (v0.2 design decision)

CLI reads API keys in precedence:
1. Environment variable: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, etc.
2. Config file: `~/.archmap/config.json` with `0600` permissions. Created via `archmap config set-key <provider> <key>`.

Never `--api-key` flag (leaks into shell history).

HTML report does NOT contain the key — report is static, opened from `file://`, can't make API calls. AI runs in the CLI process at generate time; AI-generated content is injected as static text.

## Version Roadmap

### v0.2 — AI Layer

- `--ai` flag enables AI features
- AI architecture summary injected into HTML and prepended to `archmap.md`
- Providers: Claude (recommended), OpenAI, Ollama (local/free)
- API key via env var or config file
- `archmap chat` — interactive terminal Q&A, read-only
- Vitest introduced for AI provider abstractions
- npm publishing workflow (Changesets → Actions → npm)
- Pre-publish dry-run check (verifies tarball `files` allowlists)

### v0.3 — Drift Detection

- `archmap snapshot` → `.archmap/snapshots/`
- `archmap diff` compares snapshots
- Colored terminal output + markdown diff file
- Foundation for v0.4 GitHub Action

### v0.4 — GitHub Action

- Runs on PRs
- Compares PR branch vs main snapshot
- PR comment with summary + before/after diagrams
- Optionally commits updated `archmap.md` back to PR
- Configuration via `.archmap.yml`

### v0.5 — VS Code Extension

- Wraps `@archmap/core`
- Webview panel for diagrams
- Copilot integration via VS Code Language Model API (no key needed)
- Command palette: "archmap: Generate Architecture Diagram"
- Optional live update on save

### Future

- Watch mode
- GitHub URL input
- Deeper language support: Rust, Ruby, PHP, Kotlin, Swift
- Interactive web demo (needs backend)

## archmap's Differentiators

- Parses actual code with web-tree-sitter AST, not file trees
- Multiple diagram layers, not one flat diagram
- Emits `archmap.md` — agent-readable, Cursor/Claude Code/Copilot pick it up automatically. No competitor does this.
- Works on local codebases, not just GitHub URLs
- Self-contained HTML with light/dark mode, no server
- Drift detection + CI/CD (v0.3–0.4)
- AI is optional, not required
- Free, open source, MIT

## Design & Branding

- Name: archmap
- Accent: `#6c5ce7` (sparing use)
- Aesthetic: minimal, typography-forward, generous whitespace — Linear / Supermemory / Cluely / Vercel docs / Raycast
- Light + dark mode first-class
- Typography: JetBrains Mono (code/technical), Inter or DM Sans (body)
- No gradients, glassmorphism, neon, glow, AI-slop
- Logo: text-based, monospace, purple accent. No icon.

## Communication Style

- Code: clean TypeScript, proper types, no `any`, meaningful variable names
- Explanations: direct, concrete examples, backend/infra engineering knowledge assumed
- Architecture decisions: explain the tradeoff, not just the choice
- Docs: developer-focused, concise, terminal examples
- Commit messages (agents): Conventional Commits, 5–10 words
- Commit messages (Misbah): whatever he wants
- Don't over-engineer. Ship the simplest thing that works.

## Files in This Project

- `docs/archmap-instructions.md` — this document
- `docs/claude-code-preamble.md` — session bootstrap block
- `docs/prompts-for-v1.md` — task-level prompts
- `docs/landing-page-prompt.md` — brief for the Claude Design session
- `templates/report.html` + `templates/styles.css` — HTML report template
- `website/index.html` — landing page (Claude Design output)
- `website/README.md` — operator notes for landing page
- `.coderabbit.yml` — PR review config
- `scripts/smoke-test.{sh,ps1}` — pack+install smoke test
- `tests/fixtures/sample-express-app/` — fixture for smoke tests
- Future RFCs/ADRs go in `docs/`
