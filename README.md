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
Scanned /work/spring-petclinic
50 files, 4324 lines, 11 modules, 17 routes, 6 models in 0.1s
  /work/spring-petclinic/archmap-report.html
  /work/spring-petclinic/archmap.md
  /work/spring-petclinic/archmap-report.json
```

Real output on [spring-petclinic](https://github.com/spring-projects/spring-petclinic). The file paths are clickable links in terminals that support them.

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

## AI summary and chat

Optional. The core features never need a network or a key.

```bash
archmap --ai                       # adds a short AI summary to archmap.md and the report
archmap chat                       # ask questions about the project in the terminal
archmap --ai --provider openai     # claude (default), openai or ollama
archmap --ai --provider ollama --model llama3
archmap config set-key claude      # saves a key to ~/.archmap/config.json (mode 600)
```

- Both commands send `archmap.md` (structure and file paths, no source code) to the provider. Ollama runs on your machine.
- Keys come from `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` first, then the config file. There is no key flag, and keys are never written to any output.
- If the provider fails, the three files are still written and archmap exits with an error.
- Answers come only from the map and can still be wrong. The summary says which model wrote it.

## Leaving files out

Files in `.gitignore` are skipped. Add a `.archmapignore` (same syntax) for anything else, such as test fixtures.

## Language support

Every language below gets the architecture layer from real import edges, plus functions and classes. The other layers depend on the framework.

| Language   | Routes and API surface        | Schema                         |
| ---------- | ----------------------------- | ------------------------------ |
| TypeScript, JavaScript | Express, Fastify, Koa, Next.js | Prisma, Drizzle, TypeORM |
| Python     | FastAPI, Flask                | SQLAlchemy, SQLModel           |
| Go         | net/http, Gin                 | GORM                           |
| Java       | Spring                        | JPA                            |
| C#         | ASP.NET (controllers, minimal APIs) | EF Core                  |
| C++, Rust, Ruby | none (empty state shown) | none (empty state shown)       |

Known limits are listed in each language's source file as `shortcut:` comments (for example, Go imports are matched by folder name, not `go.mod`).

## Roadmap

- **Future.** Watch mode, GitHub URL input, PHP, Kotlin and Swift.

## Contributing

archmap is solo-maintained for now. The full project spec — architecture, conventions, monorepo structure, deployment, roadmap — lives in [`docs/archmap-instructions.md`](./docs/archmap-instructions.md). Read it before opening a PR.

## License

MIT. See [LICENSE](./LICENSE).
