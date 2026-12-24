# archmap

> see your codebase's architecture — open source, local-first, AI-agent-friendly.

archmap is a CLI that analyzes any codebase using [web-tree-sitter](https://github.com/tree-sitter/tree-sitter) AST parsing — not file trees, not LLM guesswork — and emits a self-contained interactive HTML report, an agent-readable `archmap.md` summary, and a raw JSON graph. It runs locally, with no server, account, or API key required for core features. Other tools read file trees, forward source code to an LLM, or charge for SaaS. archmap parses real code, producing multiple diagram layers, and dropping a markdown architecture summary that Cursor, Claude Code, and Copilot pick up automatically. MIT licensed.

## Install

v0.1 is not yet on npm (it will be `npx @misbahan/archmap`). Install from source:

```bash
git clone https://github.com/MisbahAN/archmap.git
cd archmap
pnpm install
pnpm build
pnpm --filter @misbahan/archmap link --global
```

Requires Node.js `>=22` and `pnpm` (versions pinned in `.nvmrc` and `package.json`).

## Usage

Run `archmap` inside any project directory:

```console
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

The `open` link is a clickable `file://` link (OSC 8 — supported by most modern terminals).

## What archmap generates

Three artifacts, written to the project root:

- **`archmap-report.html`** — interactive, self-contained HTML report. Tabs for system architecture, data flow, schema/ERD, and API surface. Light + dark mode, no server.
- **`archmap.md`** — agent-readable markdown summary with Mermaid diagrams inline. Designed to be picked up by Cursor, Claude Code, and Copilot as project context.
- **`archmap-report.json`** — raw graph (files, imports, routes, models, deps, warnings). Source of truth for the other two artifacts.

## Why `archmap.md`?

AI coding agents read repository markdown by default. A static `archmap.md` at the repo root means every Cursor / Claude Code / Copilot session starts with an accurate, structural view of the codebase — no manual context dumping, no stale wiki pages.

## Usage

```bash
archmap [path] [--out <dir>]
```

Writes `archmap-report.html`, `archmap.md` and `archmap-report.json` to the project root (or `--out`).

## Language support

Every language below gets the architecture layer from real import edges, plus functions and classes. The other layers depend on the framework.

| Language   | Routes and API surface        | Schema                         |
| ---------- | ----------------------------- | ------------------------------ |
| TypeScript, JavaScript | Express, Fastify, Koa, Next.js | Prisma, Drizzle, TypeORM |
| Python     | FastAPI, Flask                | SQLAlchemy                     |
| Go         | net/http, Gin                 | GORM                           |
| Java       | Spring                        | JPA                            |
| C#         | ASP.NET (controllers, minimal APIs) | EF Core                  |
| C++, Rust, Ruby | none (empty state shown) | none (empty state shown)       |

Known limits are listed in each language's source file as `shortcut:` comments (for example, Go imports are matched by folder name, not `go.mod`).

## Roadmap

- **v0.2 — AI layer.** `--ai` flag for AI architecture summaries (Claude / OpenAI / Ollama), `archmap chat` for read-only terminal Q&A, npm publishing.
- **v0.3 — Drift detection.** `archmap snapshot` and `archmap diff` for tracking architectural change over time.
- **v0.4 — GitHub Action.** PR-time architecture diffs commented inline.
- **v0.5 — VS Code extension.** Webview panel, Copilot integration via VS Code Language Model API.
- **Future.** Watch mode, GitHub URL input, PHP, Kotlin and Swift.

## Contributing

archmap is solo-maintained for now. The full project spec — architecture, conventions, monorepo structure, deployment, roadmap — lives in [`docs/archmap-instructions.md`](./docs/archmap-instructions.md). Read it before opening a PR.

## License

MIT. See [LICENSE](./LICENSE).
