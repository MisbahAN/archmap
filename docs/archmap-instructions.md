# archmap: project spec

The source of truth for what archmap is. `CLAUDE.md` and `CONVENTIONS.md` hold the working rules. The README holds the user-facing details.

## What it is

One command in any project. It parses the code with tree-sitter and writes three files. No server, account, key or config is needed, and there is no telemetry.

| File | For |
| --- | --- |
| `archmap-report.html` | People. One offline file with six tabs. |
| `archmap.md` | AI agents. Safe to commit. |
| `archmap-report.json` | Tools. The graph everything else is rendered from. |

Every number in the README, the site and a report is measured.

## How it works

1. Walk files with `globby`, honouring `.gitignore` and `.archmapignore`. Skip `node_modules`, build output, minified files and files over 1 MB.
2. Parse with `web-tree-sitter`. Extract imports, declarations, routes, models and dependencies.
3. Read the system design from deploy config (compose, Dockerfile, `render.yaml`, `vercel.json`, `package.json`, `.csproj`) and from the syntax tree (`extractors/uses.ts`).
4. Build one plain JSON graph, then render HTML, markdown and JSON from it. Same input gives the same output, with everything sorted.
5. One bad file never stops a run. It becomes a warning and the rest is still read. Extractors never throw.

## The report

- **System design:** the browser, services, workers, databases, caches, queues, storage and outside APIs, with an arrow for each way they talk. A solid arrow is found in code or config. A dashed arrow is likely and says why. Click a box or arrow for the file and line that prove it. Parts that only exist for development are behind "Show dev tools". With fewer than two parts the report opens on Modules and says why.
- **Modules, Imports, Schema, API, Details:** the module map, the files a route reaches, models, routes, and files, entities and dependencies.
- Diagrams are laid out by the CLI with ELK and written as plain SVG. The page has no diagram library. Fonts are embedded. Light and dark themes, and the choice is remembered.
- Scanned text is escaped. Export JSON and Copy Mermaid work in the browser and in VS Code.

## `archmap.md`

Summary, stats, system design, system architecture, data flow per entry point, schema, API surface, key files by role, dependencies, and a footer with version and time. An empty section says so in one line.

## Commands

```
archmap [path] [--out <dir>] [--ai]
archmap chat [path]
archmap snapshot [path] [--name <name>]
archmap diff [path] [--from <snapshot> | --against <dir>]
archmap config set-key <claude|openai>
```

`--ai` and `chat` send `archmap.md` (structure and paths, no source) to Claude, OpenAI or Ollama. Keys come from the environment or `~/.archmap/config.json` (mode 600), never from a flag, and never into a report.

`.archmap.yml` sets `path` for the Action and can rename, hide or add parts and links in System design.

## Languages

All of TypeScript, JavaScript, Python, Go, Java, C#, C++, Rust and Ruby get modules, imports, functions and classes. Routes and models need a known framework: Express, Fastify, Koa and Next.js with Prisma, Drizzle and TypeORM; FastAPI and Flask with SQLAlchemy and SQLModel; net/http and Gin with GORM; Spring with JPA; ASP.NET with EF Core. C++, Rust and Ruby show empty states for the rest. The README table must match this.

## What it can't detect

Calls (it follows imports), routes built at runtime, Spring Data, Django settings, Rust sqlx, gRPC and .NET Aspire. Services built from one folder share arrows.

## Shipped as

- **npm:** `@misbahan/archmap`, core bundled in. Published from a `v*` tag by CI with provenance.
- **GitHub Action:** root `action.yml`. Comments on a pull request with the architecture diff.
- **VS Code:** `packages/vscode`, published on the Marketplace as `misbahan.archmap-system-design`, uploaded by hand. The one command that sends data is the optional Copilot summary.
- **Site:** `website/`, a static page on Vercel, with a real example report.

## Tests

One small fixture project per language with its expected graph, hand-written expectations for System design, and a pack smoke test on three operating systems. Vitest covers only AI provider code. Tests never use the network.

## Ask first

Publishing anything, the first production deploy, repo visibility, branch protection or secrets, buying anything, deleting branches, force-pushing, dropping something from the definition of done.
