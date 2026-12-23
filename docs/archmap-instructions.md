# archmap: project instructions

The one source of truth. `CLAUDE.md` and `CONVENTIONS.md` hold the working rules.

## What it is

One command in any project. It scans the code, parses it into ASTs, builds a dependency graph, and writes three files. No server, account, API key or config. No telemetry, ever.

Why: people using AI to write code lose track of the structure, and their agents grep around to rediscover it every session.

## Definition of done

Each resume bullet must be literally true, with proof:

- Open-source CLI rendering 4 Mermaid architecture layers from codebases in 8+ languages.
- 3 outputs per run: interactive HTML report, agent-readable markdown, JSON graph.
- One Turborepo monorepo distributed on npm, VS Code Marketplace and GitHub Actions.

If a bullet cannot be made true, say so and write an accurate replacement. Never stretch a claim.

## Decisions

| Area | Decision |
| --- | --- |
| Name | Project and command stay `archmap`. npm package: `@misbahan/archmap`, core bundled in, one package. |
| Language | TypeScript strict, `noUncheckedIndexedAccess`, no `any`, no `@ts-ignore`. ESM only. |
| Repo | pnpm + Turborepo. Core is shared by CLI, extension and Action. |
| Parser | `web-tree-sitter` with official `tree-sitter-<lang>` WASM grammars copied in at build time. Not `tree-sitter-wasms`. |
| CLI | Commander. Build: tsup (it adds the shebang). Lint: Biome only. |
| Diagrams | Mermaid. Version bumps: Changesets. |
| Config | None until the Action needs `.archmap.yml`. |
| Node | `engines >=22`. |
| Docker | No. |
| Report | Fully offline: Mermaid and svg-pan-zoom inlined, system-font fallback. One file, about 3.5 MB. |
| Domain | Free `.vercel.app` URL. Decide on `archmap.dev` at the end. |
| Merging | Claude squash-merges after CI is green and CodeRabbit comments are handled. Misbah reviews at each phase end. |

## Flow

1. Walk files with `globby`, respecting nested `.gitignore`. Also skip `node_modules`, `dist`, `.git`, `.turbo`, `.next`, `.vercel`, `coverage`, minified files, files over 1 MB.
2. Parse with `web-tree-sitter`.
3. Extract imports, exports, functions, classes, routes, models, Zod schemas, dependencies.
4. Build one plain JSON graph. String IDs, no object references.
5. Render HTML, markdown and JSON from that graph. No duplicated logic.

## Outputs (project root)

| File | For |
| --- | --- |
| `archmap-report.html` | People. Interactive, one file. |
| `archmap.md` | AI agents. Safe to commit. |
| `archmap-report.json` | Tools. The source of truth. |

Terminal output prints real numbers and the real scan path, with a clickable `file://` link (OSC 8, `terminal-link`).

## The four layers

- **System architecture:** `flowchart TB`, one node per module (directory), edges from combined imports. On big repos, group or cap nodes and say what was collapsed.
- **Data flow:** one `sequenceDiagram` per entry point, from real imports and calls. Never invent steps.
- **Schema:** `erDiagram`, one entity per model, relations from field references.
- **API surface:** Mermaid diagram (routes grouped by resource, pointing to handlers) plus a table (method, path, handler, auth, validation).

Entry points: HTTP routes, CLI mains (`cli.ts`, `main.ts`, `bin/`), library mains (`package.json` `main`/`exports`), queue consumers when detected.

## Languages

| Languages | Must do |
| --- | --- |
| All 9: TypeScript, JavaScript, Python, Go, Java, C#, C++, Rust, Ruby | Correct system architecture from real import edges, plus functions and classes. |
| TypeScript, JavaScript | All four layers in full. |
| Python, Go, Java, C# | Routes and models for the main framework: FastAPI/Flask + SQLAlchemy, net/http or Gin + GORM, Spring + JPA, ASP.NET + EF Core. |
| C++, Rust, Ruby | Architecture layer only. Other layers show an honest empty state. |

The README support table must match what really works.

### TypeScript and JavaScript detail

- **Imports:** default, named, namespace, side-effect, type-only, `require`, dynamic `import()`. Resolve missing extensions and `index` files. Support `tsconfig` paths and workspace packages. Bare package imports are dependencies, not edges.
- **Routes:** Express, Fastify (including `fastify.route()`), Koa, Next.js App Router (`app/**/route.ts`, `[id]` becomes `:id`), Next.js Pages API (method from `req.method` checks, else `ALL`).
- **Route extras:** auth middleware (`authenticate`, `requireAuth`, `isAuthenticated`, `passport.authenticate`), validation (Zod, Yup, Joi).
- **Models:** Prisma (regex is fine for `.prisma`), Drizzle (`pgTable`, `mysqlTable`, `sqliteTable`, `.references()`), TypeORM (`@Entity`, columns, relations).
- **Dependencies:** from `package.json`. Dev and prod separate, prod wins if in both.
- Match AST node types, never raw text.

## Errors

- One bad file never kills a run. Skip it, print `⚠ skipped: path (reason)`, record in `warnings[]`. Many warnings print as a count.
- Syntax errors are not failures: tree-sitter still returns a tree, extract what you can.
- Dynamic route paths: skip and warn.
- Extractors never throw. No stack traces unless `DEBUG=archmap*`.
- Same input, same output. Sort everything. Only the timestamp may differ.

## `archmap.md`

In order: 1–2 sentence summary, stats, system architecture, data flows (one per entry point), schema, API surface (diagram and table), key files by role, dependencies (prod/dev), footer with version and timestamp. An empty layer gets one line saying so. Cap data flows on big repos and point to the JSON.

## HTML report

- Minimal, lots of whitespace, type-driven (Linear, Vercel docs, Raycast). No gradients, glass, neon or glow.
- Purple `#6c5ce7` used sparingly. JetBrains Mono for code, Inter for body. Logo is the wordmark.
- Light and dark equal. Follow the system, toggle saved in `localStorage`. Diagrams re-render on toggle.
- Top bar: wordmark, version, project name, quiet stats, copyable install command, Export JSON, theme toggle. No re-scan button.
- Tabs: System architecture, Data flow, Schema, API surface, Details.
- Every panel has a fixed max height and scrolls inside. Must hold 500 files, 80 routes, 40 models.
- Diagrams: pan, zoom, fit, reset. Curved edges (`basis`), neutral fill, 1px border, 14px mono. Check by eye.
- Data flow: entry point dropdown with an honest empty state. Search and filters on files, routes, entities, dependencies. PK/FK/UK legend on schema.
- AI callout hidden completely when there is no AI content.
- Safety: Mermaid `securityLevel: 'strict'`. Escape all scanned text. Escape `</` inside JSON script tags.
- Never show a number we did not measure. No runtime numbers.

## Tests

- One small fixture project per language with expected graph output checked in CI.
- Pack smoke test on three OSes: build, `pnpm pack`, install the tarball in an empty folder, run on a fixture, check all three outputs.
- Vitest only for AI provider code. Tests never hit the network.

## Phases

0. Reset. 1. Engine. 2. v0.1 working locally, validated on 8+ real repos. 3. npm publish. 4. Drift detection (`archmap snapshot`, `archmap diff`). 5. GitHub Action (root `action.yml`, one updated PR comment, `.archmap.yml`). 6. VS Code extension (webview, Copilot summaries via the Language Model API, `.vsix`, Open VSX). 7. Landing page in `website/` on Vercel. 8. AI layer (`--ai`, `archmap chat`; Claude, OpenAI, Ollama; keys from env or `~/.archmap/config.json` at `0600`, never a flag, never in HTML). 9. Wrap-up.

Not doing: watch mode, GitHub URL input, hosted demo, PHP/Kotlin/Swift, Notion or Eraser integrations.

## Publishing

- npm: trusted publishing (OIDC). The first version is published by hand. Scoped packages need `--access public`.
- GitHub Action: `action.yml` at the repo root so `uses: MisbahAN/archmap@v1` works.
- VS Code: no Azure DevOps tokens (global ones die Jan 27, 2027). First release is a `.vsix` uploaded by hand. Also publish to Open VSX.

## Landing page

One static page. Say plainly what it does. Sections: nav, hero with terminal output, problem, what it does, `archmap.md` with and without it plus a real sample, comparison table (recheck every cell), install, real screenshots, footer. Works at 375, 768, 1280, 1920 px, keyboard accessible, good contrast. Every number measured.

## Stop and ask first

Publishing anything, the first production deploy, repo visibility, branch protection or secrets, buying anything, deleting branches, force-pushing, dropping something from the definition of done.
