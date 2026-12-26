# archmap

archmap turns a codebase into an interactive architecture report, a markdown map for AI agents and a JSON graph, with one command that runs on your machine.

![The archmap report for the example voting app, System design tab](https://raw.githubusercontent.com/MisbahAN/archmap/main/docs/report.png)

## Use it

```bash
npx @misbahan/archmap
```

Run it in any project folder. It needs Node.js 22 or newer. The files are written to the project root, or to `--out <dir>`.

## What you get

- **`archmap-report.html`**: one file, works offline. Tabs for system design, modules, imports, schema, API and details, with light and dark themes.
- **`archmap.md`**: the same map as plain text with Mermaid diagrams, for Cursor, Claude Code, Copilot and other agents to read.
- **`archmap-report.json`**: the raw graph of files, imports, routes, models and dependencies.

archmap reads real code with [web-tree-sitter](https://github.com/tree-sitter/tree-sitter). It does not guess from file names and it sends nothing anywhere unless you ask for an AI summary.

## System design

The first tab draws the system the way you would on a whiteboard: clients, services, workers, databases, caches, queues, file storage and outside APIs, with each arrow named by how the two talk (HTTP, WebSocket, SQL, publish, consume).

- It reads `docker-compose.yml`, `Dockerfile`, `render.yaml`, `vercel.json`, `package.json` (React, Next.js) and the code for Postgres, MySQL, SQL Server, MongoDB, ClickHouse, Redis, Kafka, RabbitMQ, SQS, S3 and a few outside APIs.
- It never draws a part that is not in the repo. A solid arrow is backed by code or config. A dashed arrow is likely, and the reason is shown. Click any box or arrow to see the file and line.
- It draws the browser when a service sends HTML or the repo has frontend code, and names the host when a config file proves it ("Go, on Render").
- Parts that only exist for development (a compose profile, a seed or bench job) stay behind "Show dev tools".
- It never reads or stores passwords, keys or env values.
- With fewer than two parts it opens on Modules and says why.

To rename, hide or add a part, put this in `.archmap.yml`. Added parts are marked "added by you".

```yaml
system:
  rename: { db: Orders DB }
  hide: [seed]
  add:
    - { name: Stripe, kind: external, tech: Stripe API }
  links:
    - { from: api, to: Stripe, label: HTTP }
```

## Languages

Every language gets modules, imports, functions and classes from real import edges. Routes and schema depend on the framework.

| Language | Routes and API surface | Schema |
| --- | --- | --- |
| TypeScript, JavaScript | Express, Fastify, Koa, Next.js | Prisma, Drizzle, TypeORM |
| Python | FastAPI, Flask | SQLAlchemy, SQLModel |
| Go | net/http, Gin | GORM |
| Java | Spring | JPA |
| C# | ASP.NET (controllers, minimal APIs) | EF Core |
| C++, Rust, Ruby | none | none |

## Limits

- It follows imports, not calls. The Imports tab lists the files a route reaches, not a request trace.
- Routes and models are found only for the frameworks above. Routes built at runtime are missed.
- Go imports are matched by folder name, not `go.mod`.
- Dependencies are read from `package.json`, `go.mod`, `requirements.txt`, `.csproj` and `Directory.Packages.props`. Other Python manifests (`pyproject.toml`, `setup.py`, `Pipfile`) and Rust, Ruby, Java and C++ manifests show as "not read".
- System design reads stores and APIs only through the libraries and clients archmap knows. Spring Data, Django settings, Rust sqlx, gRPC calls and .NET Aspire are not read, so those links are missing.
- Services built from the same folder get the same arrows.
- Each language's other shortcuts are `shortcut:` comments in its source file.

Files in `.gitignore` are skipped. Add a `.archmapignore` (same syntax) for anything else.

## AI summary and chat

Optional. The core never needs a network or a key.

```bash
archmap --ai                       # adds a short AI summary to archmap.md and the report
archmap chat                       # ask questions about the project in the terminal
archmap --ai --provider openai     # claude (default), openai or ollama
archmap config set-key claude      # saves a key to ~/.archmap/config.json (mode 600)
```

Both commands send `archmap.md` (structure and file paths, no source code) to the provider. Ollama runs on your machine. Keys come from `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` first, then the config file. There is no key flag. Answers come only from the map and can be wrong.

## Contributing

The project spec is in [`docs/archmap-instructions.md`](./docs/archmap-instructions.md). Read it before opening a PR.

## License

MIT. See [LICENSE](./LICENSE).
