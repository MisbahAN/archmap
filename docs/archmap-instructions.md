# archmap — Project Instructions

You are helping build archmap, an open-source CLI developer tool. This is the single source of truth for the project. Anything not listed here is undecided and should be raised before acting on it.

## What archmap Is

A CLI tool that analyzes any codebase using tree-sitter AST parsing (not just file trees or READMEs) and generates an interactive, self-contained HTML report containing multiple architecture diagram layers. It runs locally, produces a single HTML file plus an agent-readable markdown summary, and requires no server, account, or API keys for core features.

The core thesis: developers (especially those using AI to write code) need a way to see what their codebase looks like structurally. Existing tools either only read file trees (GitDiagram), send raw code to an LLM (Swark), or are paid SaaS products (CodeSee, CodeViz). archmap goes deeper by parsing actual code, producing multiple diagram types, emitting an AI-agent-readable architecture summary, and remaining free and open source.

## Repository

github.com/MisbahAN/archmap

## Tech Stack

- Language: TypeScript (strict, no `any`, `noUncheckedIndexedAccess: true`)
- Runtime: Node.js latest LTS (pinned via `.nvmrc` and the `engines` field in each `package.json`)
- Module format: ESM only (`"type": "module"` everywhere). No dual CJS/ESM publishing.
- Package manager: pnpm
- Monorepo tooling: Turborepo
- AST parsing: web-tree-sitter (WASM build) — no native bindings, zero install-time compilation
- Diagram rendering: Mermaid.js (embedded in the HTML report; also rendered by agents in `archmap.md`)
- CLI framework: Commander.js
- File walking: globby + ignore (for `.gitignore` support)
- Terminal links: terminal-link (OSC 8 clickable URLs)
- Build: tsup (esbuild-based, single config per package)
- Lint + format: Biome (single tool, no ESLint, no Prettier)
- Pre-commit: Husky + lint-staged, running Biome on staged files only
- Versioning + changelogs: Changesets
- Tests: none in v0.1 (deliberately deferred; smoke test via pnpm pack instead)
- Landing page: static HTML on Vercel, deployed on every PR via Vercel's GitHub integration
- License: MIT

## Monorepo Structure

```
archmap/
├── .changeset/                # Changesets config and pending changes
├── .github/
│   └── workflows/             # CI workflows
├── .husky/                    # Pre-commit hooks
├── docs/
│   ├── archmap-instructions.md  # This document
│   ├── prompts-for-v1.md        # Task-level prompts for v0.1 Claude Code sessions
│   └── landing-page-prompt.md   # Brief for the Claude Design session that builds archmap.dev
├── packages/
│   ├── core/                  # Analysis engine (published as @archmap/core)
│   │   ├── src/
│   │   │   ├── parsers/       # web-tree-sitter parsers per language
│   │   │   │   ├── typescript.ts
│   │   │   │   ├── python.ts
│   │   │   │   ├── go.ts
│   │   │   │   ├── csharp.ts
│   │   │   │   ├── cpp.ts
│   │   │   │   └── java.ts
│   │   │   ├── extractors/
│   │   │   │   ├── imports.ts
│   │   │   │   ├── routes.ts
│   │   │   │   ├── models.ts
│   │   │   │   ├── functions.ts
│   │   │   │   └── config.ts
│   │   │   ├── graph/
│   │   │   │   ├── builder.ts
│   │   │   │   ├── types.ts
│   │   │   │   └── diff.ts    # v0.3
│   │   │   ├── renderers/
│   │   │   │   ├── mermaid.ts
│   │   │   │   ├── json.ts
│   │   │   │   ├── markdown.ts  # Emits archmap.md (agent-readable summary)
│   │   │   │   └── html.ts      # Injects data into report template
│   │   │   ├── ai/            # v0.2
│   │   │   │   ├── providers/
│   │   │   │   ├── summarizer.ts
│   │   │   │   └── chat.ts
│   │   │   └── index.ts
│   │   ├── wasm/              # Bundled tree-sitter grammar WASMs
│   │   ├── package.json
│   │   └── tsup.config.ts
│   ├── cli/                   # CLI wrapper (published as archmap)
│   │   ├── src/
│   │   │   ├── commands/
│   │   │   │   ├── analyze.ts
│   │   │   │   ├── snapshot.ts    # v0.3
│   │   │   │   ├── diff.ts        # v0.3
│   │   │   │   └── chat.ts        # v0.2
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsup.config.ts
│   ├── vscode/                # v0.5
│   └── github-action/         # v0.4
├── scripts/
│   ├── smoke-test.sh          # POSIX pack+install smoke test
│   └── smoke-test.ps1         # Windows pack+install smoke test
├── templates/
│   ├── report.html            # HTML report template ({{PLACEHOLDER}}s replaced at runtime)
│   └── styles.css
├── tests/
│   └── fixtures/
│       └── sample-express-app/  # Canonical fixture for smoke tests
├── website/                   # archmap.dev landing page (built in Claude Design, deployed via Vercel)
│   ├── index.html
│   ├── styles.css (optional)
│   └── README.md
├── .nvmrc
├── .gitignore
├── biome.json
├── turbo.json
├── pnpm-workspace.yaml
├── LICENSE
├── README.md
└── package.json
```

## v0.1 — What We're Building Now

This is the first shippable release. The CLI is not published to npm yet — users run it from a local clone via `pnpm link --global` or `node packages/cli/dist/index.js`. **The landing page is shipped in v0.1**, so `archmap.dev` exists on day one even if `npm install archmap` doesn't work yet.

### Core CLI

- Run `archmap` in a project directory (after `pnpm link --global` from the monorepo)
- Scans all source files in the directory, respecting `.gitignore`
- Parses code using web-tree-sitter (WASM)
- Extracts: file dependencies/imports, exported functions/classes, API routes, database models/schemas, config patterns
- Builds an internal dependency graph (plain JSON, in-memory)
- Generates four diagram layers:
  - System architecture — Mermaid flowchart TB
  - Data flow — one Mermaid sequence diagram per detected entry point, user-selectable via dropdown
  - Schema / ERD — Mermaid erDiagram
  - API surface — styled HTML table (not Mermaid)
- Injects diagrams + metadata into the HTML report template via `{{PLACEHOLDER}}` string replacement
- Emits three artifacts in the project root:
  - `archmap-report.html` — self-contained interactive report
  - `archmap.md` — agent-readable architecture summary
  - `archmap-report.json` — raw analysis graph, source of truth
- Prints all three file paths; the HTML path is a clickable `file://` link (OSC 8 via `terminal-link`)

### Error Handling

- If web-tree-sitter cannot parse a file: skip it, print a short warning to the terminal (`⚠ skipped: path/to/file.ts (parse error)`), record the skip in `archmap-report.json` under `warnings[]`.
- Never bail on the whole run for a single file failure.
- Unsupported language (no parser available) → same treatment, skip + warn.

### The archmap.md Artifact (Agent-Readable Summary)

First-class output, not an afterthought. Structure:

- Headline summary (1–2 sentences)
- Stats block (files, modules, routes, models, dependencies)
- System architecture — Mermaid fenced code block
- Data flow — Mermaid sequence diagrams for each detected entry point
- Schema/ERD — Mermaid erDiagram fenced block
- API surface — markdown table (method, path, handler, auth, validation)
- Key files list with their roles
- Dependencies grouped by production / dev
- Footer: `generated by archmap vX.Y.Z at {{TIMESTAMP}}`

Generated from the same graph that feeds the HTML and JSON — no duplicated logic, just a different renderer.

### Language Support (v0.1)

- Full extraction: TypeScript, JavaScript (imports, exports, classes, functions, Express/Fastify/Next.js routes, Prisma/Drizzle/TypeORM models, Zod schemas)
- Basic extraction (file dependencies only): Python, Go, C#, C++, Java
- Architecture must support adding deeper extraction for any language via new extractor modules without touching the core graph builder

### HTML Report

- Light mode and dark mode, both first-class; toggle in top bar, respects `prefers-color-scheme`, persists in `localStorage`
- Aesthetic: minimal, typography-forward, generous whitespace (Linear / Supermemory / Cluely / Vercel docs / Raycast inspired)
- Purple `#6c5ce7` primary accent, used sparingly
- Sticky top bar: archmap wordmark + version, project name, quiet metadata, theme toggle, Export JSON button, copyable `$ archmap` snippet
- Stats row: plain typographic numbers with small labels
- Tab navigation: System architecture, Data flow, Schema/ERD, API surface, Details
- Every panel has bounded max-height with internal scrolling
- Diagrams have pan/zoom controls (`svg-pan-zoom` CDN) and fixed container heights
- Data flow tab has a dropdown selector; CLI populates `{ id, label, mermaidCode, summary }[]`
- File list, routes table, entities list, dependencies grid each have client-side search inputs and filter chips
- API surface tab: styled HTML table with sticky header, search, method filter chips
- Details tab: files + entities two-column layout, dependencies grid below
- Footer: "generated by archmap" + GitHub link + timestamp
- Only external runtime dependencies: Mermaid.js CDN, svg-pan-zoom CDN
- Mermaid re-initialized on theme toggle so diagram colors track the active mode

### Mermaid Diagram Styling (Important — Default Output Is Not Acceptable)

Default Mermaid renders as blocky, cramped, bright-blue-default shapes. For archmap, diagrams must match the design system:

- Custom Mermaid theme object per mode (light + dark), keyed to the same CSS custom properties used elsewhere in the report
- Curved edges: `flowchart.curve: 'basis'`
- Node fill: neutral off-background (`--surface` token), never saturated color
- Node stroke: 1px, `--border` token
- Font: JetBrains Mono, ~14px, consistent across all diagrams
- Generous padding inside nodes (~16px)
- Purple `#6c5ce7` reserved for active/selected state or a single emphasis accent, never default
- Edges: subtle neutral stroke, arrowhead matches
- No gradients, no drop shadows stacked on borders (pick one), no rainbow
- Re-initialize Mermaid with correct theme on every light/dark toggle

### Landing Page (archmap.dev)

A static site deployed to Vercel. Shipped in v0.1 so there's a marketing surface on day one.

**Built in Claude Design, not Claude Code.** Claude Design is a canvas-first environment for producing polished marketing pages with heavy SVG and motion work — the right tool for this job. The `docs/landing-page-prompt.md` file (generated by prompt S13) is a ready-to-paste brief for Claude Design.

Two external resources the landing page uses:

- **`landing-effects`** (github.com/Dhravya/landing-effects, `npm i landing-effects`) — the ASCII renderer and pixel-reveal effects used by supermemory.ai. Zero dependencies, framework-agnostic TS. The hero uses `createPixelReveal` with `glitchRegion: 1/3` on a stylized architecture-diagram image.
- **`supermemoryai/skills/svg-animations`** (github.com/supermemoryai/skills/tree/main/svg-animations) — a Claude skill that teaches the model to produce hand-crafted SVG animations (stroke-draw, shape morphing, SMIL, wave effects, pulsing glows, animated checkmarks). Installed at the start of the Claude Design session.

**Deployment:** manual via the Vercel dashboard. No `vercel.json` committed, no CI workflow, no tokens. Vercel's GitHub integration auto-deploys on push to `main` and creates preview deployments on every PR — this is set up once via the dashboard and doesn't need code in the repo.

**Sections:**
1. Top nav (wordmark, theme toggle, GitHub link)
2. Hero with terminal output mock + pixel-reveal canvas + Install/Star CTAs
3. The problem (two sentences)
4. What archmap does (three columns)
5. The `archmap.md` differentiator (two-column + mock preview) — the single most important visual on the page
6. Comparison table (archmap vs GitDiagram vs Swark vs CodeViz)
7. Installation (v0.1 commands + dimmed v0.2 future)
8. Screenshots (placeholders until real ones exist)
9. Footer

Same design language as the HTML report. Purple `#6c5ce7` used sparingly. JetBrains Mono + Inter/DM Sans. Light + dark mode both first-class.

**Positioning philosophy** (from Dhravya Shah's supermemory rebuild thread): cohesive positioning is more important than pretty design in early days. Say clearly "here's what archmap does." No marketing speak. State the problem, state the solution, show the output.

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

Where `open` is a clickable `file://` link via OSC 8 escape sequences.

### What v0.1 Does NOT Include

- No AI features (no `--ai` flag, no chat, no LLM-generated summaries)
- No VS Code extension
- No GitHub Action
- No watch mode or live reload
- No GitHub URL input (local directories only)
- No hosted web version of the report
- No npm publishing yet
- No unit tests (deferred; pack+install smoke test covers end-to-end)

## CI/CD

### GitHub Actions Workflows

`.github/workflows/ci.yml` — runs on every PR and every push to `main`:

**`lint` job** (single OS: `ubuntu-latest`):
1. Checkout
2. Setup pnpm (pinned version, not `@latest`)
3. Setup Node from `.nvmrc` with `cache: 'pnpm'`
4. `pnpm install --frozen-lockfile`
5. `pnpm biome:check`

**`build` job** (OS matrix: `ubuntu-latest`, `macos-latest`, `windows-latest`, `fail-fast: false`):
1. Same setup as lint
2. `pnpm typecheck`
3. `pnpm build`

**`smoke` job** (same OS matrix, added in prompt O6):
1. Depends on `build`
2. Runs `scripts/smoke-test.sh` or `.ps1` — packs tarballs, installs them in a throwaway directory, runs the installed CLI against `tests/fixtures/sample-express-app/`, asserts outputs are valid.

Workflow-level `concurrency` config cancels in-flight runs when a new commit lands on the same branch.

Any failure blocks the PR from merging (enforced via branch protection).

`.github/workflows/release.yml` — v0.2 work, not implemented in v0.1.

### Branch Protection (repo settings)

On `main`:

- Require a pull request before merging.
- Require status checks to pass:
  - `lint`
  - `build (ubuntu-latest)`, `build (macos-latest)`, `build (windows-latest)`
  - `smoke (ubuntu-latest)`, `smoke (macos-latest)`, `smoke (windows-latest)` (after O6 ships)
  - CodeRabbit
- Require branches to be up to date before merging.
- Do not allow force pushes.
- Do not allow deletions.
- Include administrators (so the repo owner can't accidentally bypass).

Direct commits to `main` are blocked. Everything goes through a PR.

### CodeRabbit (PR review)

Installed via GitHub Marketplace (free for public repos). Posts review comments on every PR.

Configured via `.coderabbit.yml` at repo root. Tuned to behave like a senior FAANG engineer focused on architectural quality rather than style (Biome handles style). Reviews emphasize: reusable patterns, code smells, inconsistencies, deprecated APIs, architectural drift, unused code, dependencies between packages.

CodeRabbit's approval is required for merge. Fallback if it proves noisy: self-hosted Qodo Merge with a custom prompt.

## Pre-Commit Hooks

Husky installs `.husky/pre-commit` running `pnpm lint-staged`. `lint-staged` runs Biome on staged files only:

- `*.{ts,tsx,js,jsx,json}` → `biome check --write`
- Other file types → no hook

If Biome finds unfixable issues, the commit is blocked. If it finds auto-fixable issues, it fixes in-place and re-stages.

Commit messages are not enforced. Write whatever you want in your own commits. Claude Code and Cursor sessions use conventional commit format (`feat:`, `fix:`, `docs:`, `chore:`) by convention, not by tool.

## Versioning (Changesets)

Every PR that changes user-facing behavior must include a changeset file. `pnpm changeset` — asks which packages changed, patch/minor/major, changelog text.

Release flow (from v0.2 onward):

1. Accumulate changesets on `main` as PRs merge.
2. Changesets GitHub Action opens a "Version Packages" PR bumping versions and updating changelogs.
3. Merging that PR triggers npm publish via the release workflow.

In v0.1 no publishing happens, but we still write changesets.

## Branching

All work on feature branches. No direct commits to `main`.

Naming:

- `feature/short-description` — new functionality
- `bug/short-description` — bug fixes
- `chore/short-description` — tooling, dependencies, config
- `docs/short-description` — README, instructions, comments

Keep branches small and tightly scoped. One branch per PR, one PR per ticket.

### Working on Multiple Branches in Parallel

Use git worktrees to run multiple Claude Code sessions simultaneously on independent branches:

```sh
git worktree add ../archmap-wt/feature-xyz -b feature/xyz
cd ../archmap-wt/feature-xyz
claude
```

Rules:
- Parallelize only tasks that touch different packages or different files.
- Serialize tasks that touch the same file.
- Remove worktree after PR merges: `git worktree remove ../archmap-wt/feature-xyz`.

### Branch Discipline for AI Agents

**Every Claude Code / Cursor session must:**

1. Start by running `git branch --show-current`. If it's `main` or doesn't match the prompt's specified branch, stop and tell the user — don't create the branch automatically.
2. Stay on the branch specified in the prompt. Never cross-cut into another task's scope.
3. One PR per branch. If scope grows, stop and raise it, don't silently expand.
4. Commit messages follow conventional commits.
5. Verify lint + typecheck pass locally before committing.
6. When PR is open, stop. Don't start the next task from the same session.

## Deployment

### Why Not Docker

Docker is not used for distribution. Every major npm CLI (TypeScript, Vite, ESLint, Prettier, Turborepo itself) ships as pure npm. For a tool that analyzes the user's own source code, Docker would be hostile: mounting repos into containers, dealing with file ownership, network permissions, etc.

"Works on my machine" bugs are prevented by four specific measures instead:

1. **`engines` field** in every `package.json` — npm warns users on unsupported Node versions.
2. **`pnpm install --frozen-lockfile` in CI** — CI uses exact lockfile versions, matching users' installs.
3. **OS matrix in CI** — every PR tested on Ubuntu + macOS + Windows, so platform-specific bugs are caught before merge.
4. **Pack+install smoke test** — CI packs the CLI as npm would, installs the tarball in a throwaway directory, and runs it against a fixture project. This catches "forgot to include templates in the published package" 99% of the time, which is the single most common cause of "works on my machine" failures.
5. **`"files"` allowlist in each `package.json`** — explicitly whitelists what gets published. Prevents shipping `.env`, `.git`, scratch files.
6. **WASM-based tree-sitter** — avoids the native-compilation issues that kill `npm install` on Windows without Visual Studio Build Tools or macOS without Xcode CLT.

These five measures together cover what Docker would solve, without the overhead.

### v0.1 (npm: not yet)

No deployment to npm. Users clone the repo, run `pnpm install && pnpm build`, and use `pnpm link --global` to get an `archmap` binary on their `PATH`.

The landing page at `archmap.dev` is deployed via Vercel and is live.

### v0.2 (npm)

Publish `@archmap/core` and `archmap` to the npm registry. Automated by a release workflow triggered by Changesets. From this point on, users `npx archmap` with no clone.

### v0.3 (npm)

Same target as v0.2. New commands (`archmap snapshot`, `archmap diff`) ship in the same npm packages.

### v0.4 (GitHub Marketplace)

Publish the `packages/github-action/` to GitHub Marketplace. Tag a release on GitHub, submit to Marketplace via the repo Releases UI (one-time form). The action is thin — wraps the CLI — so its "deployment" is a thin layer over npm.

### v0.5 (VS Code Marketplace + Open VSX)

Publish `packages/vscode/` to:

- VS Code Marketplace (Microsoft) via `vsce publish`
- Open VSX (for VSCodium, Cursor, and other non-Microsoft forks) via `ovsx publish`

Both triggered by a release workflow. Requires publisher account (free) and a Personal Access Token from Azure DevOps (free).

### AI Provider API Keys (v0.2 design decision, documented now)

The CLI reads API keys from (in order of precedence):

1. **Environment variable:** `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, etc. Primary mechanism.
2. **Config file:** `~/.archmap/config.json` with `0600` permissions:
   ```json
   {
     "providers": {
       "anthropic": { "apiKey": "sk-..." },
       "openai":    { "apiKey": "sk-..." }
     }
   }
   ```
   Created via `archmap config set-key <provider> <key>` (which handles permissions).

Never accept a key via `--api-key` flag — leaks into shell history and terminal recordings.

The HTML report does not contain the key. The HTML is static and opened from `file://` — it cannot make API calls. AI features run inside the CLI process when invoked, and the AI-generated content is injected into the HTML/markdown at generation time as static text.

## Version Roadmap

### v0.2 — AI Layer

- `--ai` flag enables AI-powered features
- AI architecture summary injected into the HTML report and prepended to `archmap.md`
- AI provider selection: Claude (recommended), OpenAI, Ollama (local/free)
- API key via env var or `~/.archmap/config.json`
- `archmap chat` — interactive terminal Q&A about the architecture (read-only)
- "Coming soon" badges in v0.1 report become functional
- Tests introduced (Vitest) for AI provider abstractions and summarization
- npm publishing workflow (Changesets → GitHub Actions → npm)
- Pre-publish dry-run check (verifies tarball `files` allowlists include everything needed)

### v0.3 — Drift Detection

- `archmap snapshot` saves current architecture graph to `.archmap/snapshots/`
- `archmap diff` compares two snapshots
- Colored terminal output + markdown diff file
- Foundation for the GitHub Action

### v0.4 — GitHub Action

- `archmap-action` runs on PRs
- Compares PR branch architecture against main branch snapshot
- Posts a PR comment with summary + before/after diagrams
- Optionally commits updated `archmap.md` back to the PR
- Configuration via `.archmap.yml` in repo root

### v0.5 — VS Code Extension

- Wraps `@archmap/core`
- Shows diagrams in a VS Code webview panel
- Integrates with GitHub Copilot via VS Code Language Model API (no API key, uses the user's Copilot subscription)
- Command palette: "archmap: Generate Architecture Diagram"
- Optional: diagram updates when files are saved

### Future (unversioned)

- Watch mode: `archmap --watch`
- GitHub URL input: `archmap https://github.com/user/repo`
- Deeper language support: Rust, Ruby, PHP, Kotlin, Swift
- Interactive web demo (paste GitHub URL → generated report, needs a backend)
- Integration with Eraser, Notion, other documentation tools

## archmap's Differentiators

- Parses actual code with web-tree-sitter AST, not just file trees
- Multiple diagram layers (arch + data flow + schema + API surface), not one flat diagram
- Emits `archmap.md` — an agent-readable architecture summary that AI coding assistants (Cursor, Claude Code, Copilot) pick up automatically. No competitor does this.
- Works on local codebases, not just GitHub URLs
- Self-contained HTML report with light/dark mode, no server needed
- Drift detection and CI/CD integration (v0.3–0.4)
- AI is optional enhancement, not a requirement
- Free, open source, MIT licensed
- Multi-language support via tree-sitter grammars

## Design & Branding

- Name: archmap
- Accent color: `#6c5ce7` (used sparingly)
- Aesthetic: minimal, typography-forward, generous whitespace — Linear / Supermemory / Cluely / Vercel docs / Raycast
- Light and dark mode are both first-class
- Typography: JetBrains Mono for code/technical, Inter or DM Sans for body
- No gradients, glassmorphism, neon, glow, or AI-slop aesthetics
- Logo: text-based, monospace, purple accent. No icon for now.

## Communication Style for This Project

- Code: clean TypeScript with proper types, no `any`, meaningful variable names
- Explanations: direct, concrete examples, assume backend/infra engineering knowledge
- Architecture decisions: explain the tradeoff, not just the choice
- README and docs: developer-focused, concise, show terminal output examples
- Commit messages (agents): conventional commits. Commit messages (human): whatever.
- Don't over-engineer. Ship the simplest version that works, then iterate.

## Files in This Project

- `docs/archmap-instructions.md` — this document
- `docs/prompts-for-v1.md` — task-level prompts for Claude Code sessions building v0.1
- `docs/landing-page-prompt.md` — brief for the Claude Design session that builds the landing page
- `templates/report.html` + `templates/styles.css` — HTML report template
- `website/index.html` — archmap.dev landing page (built in Claude Design)
- `website/README.md` — operator notes for the landing page (how to update, dependencies)
- `.coderabbit.yml` — PR review configuration
- `scripts/smoke-test.{sh,ps1}` — pack+install smoke test
- `tests/fixtures/sample-express-app/` — canonical fixture for smoke tests
- Any future RFCs or ADRs go in `docs/`
