# prompts-for-v1.md

Task-level prompts for building archmap v0.1. Each prompt is a self-contained brief for one Claude Code session on one feature branch.

## How to use this document

1. **One prompt per Claude Code session, one session per branch.** Copy the prompt, open Claude Code, paste, let it run.
2. **Prompts are grouped into sessions.** Each session has a 3–7 word title and runs multiple related prompts on one model tier back-to-back. This minimizes model switching and context loss.
3. **Parallelize where noted.** Some tasks can run in parallel via git worktrees. The prompt specifies `parallelizable: yes` or `parallelizable: no`.
4. **Every prompt starts with a conventional-commits summary line.** This becomes the branch name scope and the eventual commit message.
5. **Every prompt includes the branch-safety preamble** — the agent must verify it's on the right branch before making changes.
6. **Every prompt explicitly requests caveman plugin mode** and option C (detailed) explanations.
7. **Commit messages agents produce follow conventional commits.** You write whatever you want in your own commits.
8. **Branch discipline is absolute.** Every prompt instructs the agent to stop at PR open and not start the next task from the same session.

## The branch-safety preamble

Every prompt includes this block. Don't strip it when copying.

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match the branch specified in this prompt, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode to save tokens on verbose meta-commentary. Still provide substantive explanations (option C) — detail the tradeoffs, non-obvious choices, and any followups you identify.
>
> **Scope discipline:** Do exactly what this prompt specifies. Do not expand scope. If you discover the scope needs to change, stop and tell me — don't silently grow the task. Stop at PR open. Do not begin any other task from this session.
>
> **Commits:** Use conventional commit messages (`feat:`, `fix:`, `chore:`, `docs:`).

## Worktree quick reference

```sh
# Create a new worktree on a new branch
git worktree add ../archmap-wt/feature-xyz -b feature/xyz
cd ../archmap-wt/feature-xyz
claude

# After PR merges
cd ~/code/archmap
git worktree remove ../archmap-wt/feature-xyz
```

## Session map (at a glance)

| # | Session title | Model | Prompts | Can parallelize? |
|---|---|---|---|---|
| 1 | `Haiku scaffold cleanup` | Haiku | H1, H2, H3 | yes, all 3 in worktrees |
| 2 | `Monorepo + tooling foundation` | Sonnet | S1 → S2 → S3, S4, S5, S6 | S3/S4/S5/S6 after S2 |
| 3 | `Graph types and stubs` | Sonnet | S7 | no — single foundational task |
| 4 | `Walker and simple renderers` | Sonnet | S8, S9, S10, S12 | yes, all 4 in worktrees |
| 5 | `Landing page prep for Claude Design` | Sonnet | S13 + human workflow | no |
| 6 | `Parser infrastructure` | Opus/Sonnet | O1 → S11 | S11 waits on O1 |
| 7 | `Route and model extraction` | Opus | O2 | no |
| 8 | `Graph builder and HTML` | Opus | O3 → O4 | no, O4 needs O3 |
| 9 | `CLI wiring and smoke test` | Opus | O5 → O6 | no |

---

# SESSION 1 — `Haiku scaffold cleanup`

Open a Haiku session. Run H1, H2, H3 in three parallel worktrees — they don't touch each other's files.

## H1 — `chore: add LICENSE file`

- **Branch:** `chore/add-license`
- **Parallelizable:** yes (independent)

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/add-license`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Add an `MIT LICENSE` file at the repo root with copyright line `Copyright (c) 2025 Misbah Ahmed Nauman`. Use the standard MIT license text verbatim. Do not create any other files. Do not modify `README.md`.

PR title `chore: add LICENSE file`.

---

## H2 — `chore: pin node version`

- **Branch:** `chore/add-nvmrc`
- **Parallelizable:** yes

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/add-nvmrc`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Create a `.nvmrc` at the repo root pinning the current Node.js LTS major version as a bare string (verify the current LTS via `nodejs.org` before committing). Also add an `engines.node` field to the root `package.json` with the same major version (e.g. `">=22"`). That's it.

PR title `chore: pin node version`.

---

## H3 — `chore: clean up scaffolded file names`

- **Branch:** `chore/cleanup-scaffold`
- **Parallelizable:** yes (doesn't touch H1 or H2 files)

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/cleanup-scaffold`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

The current repo has leftover scaffolding issues to clean up before real package setup.

1. Rename `packages/cli/src/app.js` to `packages/cli/src/index.ts`. The new file contains a single line: `export {};` — placeholder, not real CLI code yet.
2. Under `packages/core/src/`, ensure these folders exist as real folders: `parsers/`, `extractors/`, `graph/`, `renderers/`, `ai/providers/`. In each add an `index.ts` containing only `export {};`.
3. Also add `packages/core/src/index.ts` with `export {};`.
4. Delete any `.gitkeep` files — no longer needed once there's a real `index.ts` in each folder.

Don't write any real logic. Don't add dependencies. Don't touch `package.json` files.

PR title `chore: clean up scaffolded file names`.

---

# SESSION 2 — `Monorepo + tooling foundation`

Open a Sonnet session. Start with S1 (blocking). After S2 merges, fork S3/S4/S5/S6 into parallel worktrees.

## S1 — `chore: wire up pnpm workspace + turborepo + tsconfig`

- **Branch:** `chore/monorepo-wiring`
- **Parallelizable:** no — everything downstream depends on this
- **Depends on:** H3

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/monorepo-wiring`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Set up the foundational monorepo wiring so every package can be built and typechecked. Read `docs/archmap-instructions.md` first — the Tech Stack and Monorepo Structure sections are authoritative.

1. **Root `package.json`** — add:
   - `"private": true`
   - `"type": "module"`
   - `"packageManager": "pnpm@<latest>"` (look up current stable version)
   - `"engines": { "node": ">=22" }` (or whatever `.nvmrc` says)
   - Scripts: `build` (turbo), `typecheck` (turbo), `biome:check`, `biome:fix`, `changeset`, `changeset:version`
   - Dev dependencies: `turbo`, `typescript`, `@biomejs/biome`, `@changesets/cli`, `tsup`, `husky`, `lint-staged`

2. **`pnpm-workspace.yaml`** — declare `packages/*` as workspaces.

3. **`turbo.json`** — configure `build` and `typecheck` with correct `dependsOn` and outputs (`dist/**`).

4. **Root `tsconfig.json`** — base shared by packages: `strict: true`, `noUncheckedIndexedAccess: true`, `target: ESNext`, `module: ESNext`, `moduleResolution: Bundler`, `esModuleInterop: true`, `skipLibCheck: true`, `declaration: true`, `declarationMap: true`. No `any`.

5. **`packages/core/package.json`** — name `@archmap/core`, version `0.1.0`, `type: module`, exports pointing to `dist/index.js`, build/typecheck scripts. Add a `"files"` allowlist: `["dist", "templates", "wasm", "README.md", "LICENSE"]`. This is a critical npm best practice — prevents accidentally shipping scratch files, `.env`, etc.

6. **`packages/core/tsconfig.json`** — extends root, `include: ["src"]`, `outDir: "dist"`.

7. **`packages/core/tsup.config.ts`** — entry `src/index.ts`, format `esm`, `dts: true`, `clean: true`, `sourcemap: true`.

8. **`packages/cli/package.json`** — name `archmap`, version `0.1.0`, `type: module`, `bin: { archmap: "dist/index.js" }`, dependency on `@archmap/core: workspace:*`, build/typecheck scripts. `"files"` allowlist: `["dist", "README.md", "LICENSE"]`.

9. **`packages/cli/tsconfig.json`** — extends root, `include: ["src"]`.

10. **`packages/cli/tsup.config.ts`** — entry `src/index.ts`, format `esm`, `dts: false`, `banner: { js: "#!/usr/bin/env node" }`, `clean: true`.

After wiring, run `pnpm install`, `pnpm build`, `pnpm typecheck` locally. Explain in the PR description any non-obvious choice (e.g. why `moduleResolution: Bundler` over `NodeNext`, why the specific `files` allowlist — answer: it prevents "works on my machine" bugs where you accidentally rely on a file that's in your local workspace but not in the published tarball).

PR title `chore: wire up pnpm workspace + turborepo + tsconfig`.

---

## S2 — `chore: set up biome + husky + lint-staged`

- **Branch:** `chore/lint-and-hooks`
- **Parallelizable:** no — depends on S1
- **Depends on:** S1

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/lint-and-hooks`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Configure Biome and pre-commit hooks.

1. **`biome.json`** at root. Formatter (2-space indent, single quotes, semicolons as-needed, trailing commas `all`, 100 char line width). Linter (recommended + `correctness/noUnusedImports`, `suspicious/noExplicitAny` as error, `style/useImportType` as error). Exclude `dist/**`, `node_modules/**`, `templates/**`, `*.md`.

2. **Husky install:**
   - `"prepare": "husky"` in root `package.json`.
   - `pnpm install` so Husky initializes.
   - `.husky/pre-commit` containing `pnpm lint-staged`.

3. **`lint-staged` config in root `package.json`:**
   ```json
   "lint-staged": {
     "*.{ts,tsx,js,jsx,json}": ["biome check --write --no-errors-on-unmatched"]
   }
   ```

4. **Verify:** touch a TS file with deliberately ugly formatting, stage, commit — Husky reformats and commits cleanly. Unstage and delete the test change before finishing.

PR title `chore: set up biome + husky + lint-staged`.

---

## S3 — `chore: add changesets`

- **Branch:** `chore/add-changesets`
- **Parallelizable:** yes (after S2)
- **Depends on:** S1

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/add-changesets`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Set up Changesets for versioning.

1. Run `pnpm changeset init` — creates `.changeset/config.json`.
2. Edit: `access: "public"`, `baseBranch: "main"`, `changelog: "@changesets/cli/changelog"`.
3. Add a placeholder initial changeset in `.changeset/` describing "initial v0.1.0 scaffolding" as a minor change for both `@archmap/core` and `archmap`.
4. Confirm scripts in root `package.json`: `"changeset": "changeset"`, `"changeset:version": "changeset version && pnpm install --lockfile-only"`.
5. Document the v0.2 release flow in the PR description.

No GitHub Actions release workflow yet — that's v0.2 work.

PR title `chore: add changesets`.

---

## S4 — `chore: add CI workflow with OS matrix`

- **Branch:** `chore/ci-workflow`
- **Parallelizable:** yes (after S2)
- **Depends on:** S1, S2

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/ci-workflow`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Create `.github/workflows/ci.yml`. Runs on every PR and push to `main`. **This is the primary defense against "works on my machine" bugs** — testing on three OSes means a Windows-only issue is caught in CI, not by a user.

Jobs:

1. **`lint`** — runs once on `ubuntu-latest`. Steps: checkout, setup pnpm (via `pnpm/action-setup` pinned by SHA or version, not `@latest`), setup Node from `.nvmrc` with `cache: 'pnpm'`, `pnpm install --frozen-lockfile`, `pnpm biome:check`. Separate from build because fast feedback on style matters and shouldn't be blocked by slow builds.

2. **`build`** — matrix over `ubuntu-latest`, `macos-latest`, `windows-latest`. Steps: same setup, `pnpm typecheck`, `pnpm build`. `fail-fast: false` so failures on all three platforms surface at once instead of bailing on the first.

Workflow-level concurrency: `concurrency: { group: 'ci-${{ github.ref }}', cancel-in-progress: true }` — cancel in-flight runs when a new commit lands on the same branch.

Do not matrix over Node versions for v0.1. Do not add a release workflow. Do not add caching beyond `setup-node`.

In the PR description, list the branch protection rules I need to configure manually:
- Require a pull request before merging to `main`.
- Require status checks: `lint`, `build (ubuntu-latest)`, `build (macos-latest)`, `build (windows-latest)`, CodeRabbit.
- Require branches to be up to date before merging.
- Do not allow force pushes or deletions.
- Include administrators.

PR title `chore: add CI workflow with OS matrix`.

---

## S5 — `chore: add CodeRabbit config`

- **Branch:** `chore/coderabbit-config`
- **Parallelizable:** yes (after S1)
- **Depends on:** S1

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/coderabbit-config`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Create `.coderabbit.yml` at repo root. Look up the current CodeRabbit config schema (`coderabbit.ai/docs/getting-started/configure-coderabbit`) before writing — the schema has evolved.

Goals:

- **Review profile:** `chill`. Focus on substantive issues, not style nits (Biome handles style).
- **Path-based instructions:**
  - `packages/core/src/extractors/**`: "Review as a senior compiler/parser engineer. Flag any assumptions about AST node shape that aren't defensively handled. Flag any extractor that silently drops data instead of emitting a warning."
  - `packages/core/src/renderers/**`: "Flag any XSS-unsafe string concatenation in HTML output. Flag inconsistencies in how the three renderers (html, markdown, json) handle the same graph data."
  - `packages/cli/src/**`: "Flag any `process.exit` that doesn't print a clear error first. Flag hardcoded paths."
  - `.github/workflows/**`: "Flag any action pinned to `@latest` or `@main` instead of a version or SHA."
- **Ignore paths:** `dist/**`, `**/*.md`, `templates/**`, `.changeset/**`.
- **Tone:** professional, terse, no emojis.
- **Custom system prompt addendum:** "This is archmap, a CLI for static codebase analysis. Reviews should prioritize: (1) architectural consistency across the monorepo, (2) defensive handling of parser failures and malformed input, (3) reusable patterns — if similar logic appears in multiple files, flag it, (4) deprecated Node or npm APIs, (5) inconsistencies with `docs/archmap-instructions.md`. Assume the reviewer is a senior FAANG engineer with 40+ years of experience — pattern recognition and architectural taste matter more than line-by-line nits."

Do not enable auto-approval. Do not enable summary comments on every PR. Do enable inline comments.

PR title `chore: add CodeRabbit config`.

---

## S6 — `docs: write v0.1 README`

- **Branch:** `docs/v0-1-readme`
- **Parallelizable:** yes (after S1)

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `docs/v0-1-readme`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `README.md` at repo root. Read `docs/archmap-instructions.md` first — the README must be consistent with it.

Structure:

1. Title `# archmap`. Tagline: "see your codebase's architecture — open source, local-first, AI-agent-friendly."
2. 3–4 sentence paragraph on what archmap is and why it exists. Mention: parses real code with tree-sitter, emits both interactive HTML and agent-readable `archmap.md`, local-first, MIT.
3. **Install** — v0.1 commands (clone + pnpm install + pnpm build + pnpm link --global).
4. **Usage** — the terminal output block from the instructions.
5. **What archmap generates** — three bullets (HTML, markdown, JSON).
6. **Why `archmap.md`?** — emphasize agent-readable as the key differentiator.
7. **Language support** — full vs basic.
8. **Roadmap** — condensed v0.2 → v0.5.
9. **Contributing** — link to `docs/archmap-instructions.md`, mention branch naming and conventional commits for agents.
10. **License** — `MIT. See [LICENSE](./LICENSE).`

Developer-focused, concise, no marketing fluff. No emoji in headings. Under ~150 lines.

Do NOT include: badges, screenshots (no report to screenshot yet), hosted demo links, `npx archmap` (not in v0.1), landing page link (the landing page exists but we should wait until v0.1 ships to link it from the README, so the link leads somewhere useful).

PR title `docs: write v0.1 README`.

---

# SESSION 3 — `Graph types and stubs`

Sonnet session. Single task, blocking.

## S7 — `feat(core): scaffold graph types and shared interfaces`

- **Branch:** `feature/graph-types`
- **Parallelizable:** no
- **Depends on:** S1

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/graph-types`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Define the TypeScript interfaces representing the analysis graph. Every extractor produces nodes/edges, every renderer consumes this graph, so getting these types right up front prevents cascading changes later.

Create `packages/core/src/graph/types.ts` exporting:

- `FileNode` — `{ id: string; path: string; language: string; role?: 'entry' | 'route' | 'service' | 'model' | 'config' | 'util' | 'other'; }`
- `ImportEdge` — `{ from: string; to: string; kind: 'static' | 'dynamic' | 'require'; }`
- `FunctionNode` — `{ id: string; fileId: string; name: string; exported: boolean; kind: 'function' | 'method' | 'arrow'; }`
- `ClassNode` — `{ id: string; fileId: string; name: string; exported: boolean; methods: string[]; }`
- `RouteNode` — `{ id: string; fileId: string; method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD' | 'ALL'; path: string; handlerId?: string; framework: 'express' | 'fastify' | 'next-app' | 'next-pages' | 'koa' | 'unknown'; auth?: string; validation?: string; }`
- `ModelNode` — `{ id: string; fileId: string; name: string; orm: 'prisma' | 'drizzle' | 'typeorm' | 'unknown'; fields: Array<{ name: string; type: string; optional: boolean; references?: string }>; }`
- `EntryPoint` — `{ id: string; fileId: string; label: string; kind: 'http-route' | 'cli-main' | 'lib-main' | 'queue-consumer' | 'other'; }`
- `DependencySpec` — `{ name: string; version: string; dev: boolean; }`
- `Warning` — `{ file?: string; kind: 'parse-error' | 'unsupported-language' | 'extractor-failure' | 'other'; message: string; }`
- `AnalysisGraph`:
  ```ts
  interface AnalysisGraph {
    version: '0.1.0';
    project: { name: string; root: string; analyzedAt: string };
    stats: { fileCount: number; routeCount: number; modelCount: number; dependencyCount: number };
    files: FileNode[];
    functions: FunctionNode[];
    classes: ClassNode[];
    imports: ImportEdge[];
    routes: RouteNode[];
    models: ModelNode[];
    entryPoints: EntryPoint[];
    dependencies: DependencySpec[];
    warnings: Warning[];
  }
  ```

All fields required except `?`. Discriminated unions. No `any`. No `unknown` leaking.

Export and re-export from `packages/core/src/index.ts`.

Also create `packages/core/src/graph/builder.ts` exporting `createEmptyGraph(project: { name: string; root: string }): AnalysisGraph` returning a zeroed graph.

In the PR description: why discriminated unions, why `id` strings instead of object references, why `version: '0.1.0'` literal.

PR title `feat(core): scaffold graph types and shared interfaces`.

---

# SESSION 4 — `Walker and simple renderers`

Sonnet session. Four prompts in parallel worktrees.

## S8 — `feat(core): file walker with gitignore support`

- **Branch:** `feature/file-walker`
- **Parallelizable:** yes
- **Depends on:** S7

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/file-walker`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Implement file discovery in `packages/core/src/walker.ts`.

Export `walkProject(root: string): Promise<DiscoveredFile[]>` where `DiscoveredFile` is `{ path: string; language: string; size: number }`.

1. `globby` for recursive find.
2. `.gitignore` via globby's `gitignore: true` (handles nested too).
3. Additionally ignore: `node_modules/**`, `dist/**`, `.git/**`, `.turbo/**`, `.next/**`, `.vercel/**`, `coverage/**`, `*.min.js`, `*.min.css`, files > 1 MB.
4. Language by extension:
   - `.ts`, `.tsx` → `typescript`
   - `.js`, `.jsx`, `.mjs`, `.cjs` → `javascript`
   - `.py` → `python`
   - `.go` → `go`
   - `.cs` → `csharp`
   - `.cpp`, `.cc`, `.cxx`, `.hpp`, `.h` → `cpp`
   - `.java` → `java`
   - Else → skip.
5. Sort by path (deterministic).

Pure function. Export from `packages/core/src/index.ts`.

PR title `feat(core): file walker with gitignore support`.

---

## S9 — `feat(core): JSON renderer`

- **Branch:** `feature/json-renderer`
- **Parallelizable:** yes
- **Depends on:** S7

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/json-renderer`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/renderers/json.ts` exporting `renderJson(graph: AnalysisGraph): string`.

1. 2-space pretty-printed JSON.
2. Sort object keys deterministically — byte-identical output on same input. Use `json-stable-stringify` (add as dep) or write ~20-line recursive helper. Justify in PR.
3. Arrays stay in original (meaningful) order.

Export from `packages/core/src/index.ts`.

PR title `feat(core): JSON renderer`.

---

## S10 — `feat(core): markdown + mermaid renderers`

- **Branch:** `feature/markdown-renderer`
- **Parallelizable:** yes
- **Depends on:** S7

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/markdown-renderer`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/renderers/markdown.ts` exporting `renderMarkdown(graph: AnalysisGraph, version: string): string`. Output follows `docs/archmap-instructions.md` § "The archmap.md Artifact" exactly:

1. `# <project name>`
2. 1–2 sentence factual headline summary from the graph.
3. `## Stats` — files, modules, routes, models, dependencies.
4. `## System architecture` — Mermaid fenced block.
5. `## Data flow` — one Mermaid sequence diagram per entry point, `### <label>` subheadings.
6. `## Schema` — Mermaid `erDiagram`. If zero models, "No database models detected."
7. `## API surface` — markdown table (Method, Path, Handler, Auth, Validation). If zero routes, "No API routes detected."
8. `## Key files` — bulleted list grouped by role.
9. `## Dependencies` — `### Production` and `### Development`.
10. Footer: `*generated by archmap v{version} at {ISO}*`

Also create `packages/core/src/renderers/mermaid.ts` exporting:
- `renderSystemArchitecture(graph): string` — `flowchart TB`
- `renderDataFlow(graph, entryPointId): string` — `sequenceDiagram`
- `renderErDiagram(graph): string` — `erDiagram`

Simple for v0.1:
- System arch: one node per module (directory), edges from aggregated imports.
- Data flow HTTP route: `Client → Handler → Service(s) → Models`.
- ERD: one entity per `ModelNode`, relationships from `fields[].references`.

No style theming in Mermaid source itself — HTML report injects themes. Agents use their own themes for `archmap.md`.

Export both from `packages/core/src/index.ts`.

PR title `feat(core): markdown + mermaid renderers`.

---

## S12 — `feat(core): dependency extractor from package.json`

- **Branch:** `feature/dep-extractor`
- **Parallelizable:** yes
- **Depends on:** S7

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/dep-extractor`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/extractors/config.ts` exporting:
- `extractDependencies(projectRoot: string): Promise<DependencySpec[]>`
- `extractProjectMeta(projectRoot: string): Promise<{ name: string }>`

`extractDependencies`:
1. Read `<root>/package.json`. Missing → return `[]`.
2. Parse safely — malformed → log Warning, return `[]`.
3. `dependencies`, `peerDependencies`, `optionalDependencies` → `DependencySpec` with `dev: false`.
4. `devDependencies` → `dev: true`.
5. `version` is the raw spec string.
6. Dedupe (prod wins on collision).
7. Sort alphabetically.

`extractProjectMeta`: reads `name`. Fallback to `path.basename(projectRoot)`.

Export from `packages/core/src/index.ts`.

PR title `feat(core): dependency extractor from package.json`.

---

# SESSION 5 — `Landing page prep for Claude Design`

The landing page is built in **Claude Design**, not Claude Code. Claude Design is a canvas-first environment for producing polished web mocks with heavy use of SVG/animation/motion — the right tool for a marketing page. Vercel deployment is manual via the Vercel dashboard (no config committed).

This session has one Claude Code prep prompt and one human-side workflow you follow yourself.

## S13 — `chore: website scaffold + Claude Design prep notes`

- **Branch:** `chore/website-scaffold`
- **Parallelizable:** yes (independent of other sessions)
- **Depends on:** S1
- **Model:** Sonnet

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/website-scaffold`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

The landing page will be designed in Claude Design, not generated here. Your job in this prompt is preparation and scaffolding only. Do NOT write the landing page content itself.

Tasks:

1. **Placeholder `website/index.html`** — one line: `<h1>archmap — coming soon</h1>` with minimal inline dark-background styles. This exists so Vercel has something to deploy against when the Vercel project is first set up. The real page replaces this later.

2. **Create `website/README.md`** — short operator-facing notes explaining:
   - This folder contains the `archmap.dev` landing page, generated in Claude Design.
   - Deployment is manual via the Vercel dashboard (no `vercel.json`, no CI workflow).
   - To update: open Claude Design, generate new HTML/CSS/JS, paste into `website/`, commit, push, Vercel auto-deploys the preview on the PR and the production deploy on merge to main.
   - The `landing-effects` npm package (github.com/Dhravya/landing-effects) provides the ASCII renderer and pixel-reveal effects used in the hero. Install instructions: `npm i landing-effects`, then `import { createPixelReveal } from 'landing-effects'`.
   - Two SVG animation patterns to prefer from supermemoryai/skills/svg-animations: stroke-draw (logo/icons) and pulse (dots/status indicators). SMIL animations preferred over CSS keyframes so SVGs work when loaded via `<img>`.

3. **Create `docs/landing-page-prompt.md`** — a ready-to-paste brief for Claude Design. This is the prompt **you** (Misbah) will paste into Claude Design later. Content it must contain:

   - **Context:** "I'm building archmap, an open source CLI tool that analyzes codebases and generates an interactive HTML report plus an agent-readable markdown summary. Full project instructions are in the attached `docs/archmap-instructions.md`. I need a single-page landing site for `archmap.dev`."

   - **Aesthetic references:** "Look at supermemory.ai, cluely.com, mintlify.com, raycast.com. Minimal, typography-forward, generous whitespace. No gradients, glassmorphism, neon, or glow. Purple `#6c5ce7` as the only accent color, used sparingly — hero CTA and one or two emphasis points, never default fill. JetBrains Mono for code/wordmark, Inter or DM Sans for body. Light AND dark mode both first-class; toggle in top nav; respects `prefers-color-scheme`; persists in `localStorage`."

   - **Cross-reference the skills:** Instruct Claude Design to install the `svg-animations` skill from `https://github.com/supermemoryai/skills/tree/main/svg-animations` at session start — that SKILL.md teaches it to produce hand-crafted SMIL + CSS SVG animations (stroke-draw, shape morphing, wave effects, pulsing glows, animated checkmarks). Also instruct it to incorporate `landing-effects` (`npm i landing-effects`, github.com/Dhravya/landing-effects) for the hero — specifically the `createPixelReveal` effect for a hero image, with `glitchRegion: 1/3`. The hero image itself should be a stylized ASCII/glyph rendering of an architecture diagram (circles + connecting lines) so it reinforces what the tool does.

   - **Positioning tone** (from Dhravya's rebuild thread): Cohesive positioning is more important than pretty design. Say clearly "here's what archmap does." No marketing speak. State the problem, state the solution, show the output. Target audience: developers who use AI coding assistants.

   - **Structure to hit** (adapted from what I've specified in this document):
     1. Top nav — `archmap` wordmark (JetBrains Mono), theme toggle, GitHub link (github.com/MisbahAN/archmap).
     2. Hero — one-line headline, two-line subhead, terminal block showing the `$ archmap` CLI output (exact text in `docs/archmap-instructions.md` § CLI Output UX). Two CTAs: "Install" (primary, purple) and "Star on GitHub" (secondary, outline). Include a pixel-reveal hero image/canvas to the right.
     3. The problem — two sentences. "AI writes your code. Does your AI assistant understand the architecture? Right now, it doesn't — it just greps."
     4. What archmap does — three columns, no cards, just typography + subtle dividers. One short paragraph per column: (a) parses real code with tree-sitter, (b) generates four diagram layers, (c) emits `archmap.md` that AI coding assistants read automatically.
     5. The `archmap.md` differentiator — the single most important section. Two-column "Without archmap.md" vs "With archmap.md in your repo root" narrative, with a ~30–40 line syntax-highlighted mock of what `archmap.md` contains (header + ```` ```mermaid ``` ```` fenced block + API surface table).
     6. Comparison table — 5 rows × 4 columns. archmap vs GitDiagram vs Swark vs CodeViz. Criteria: Parses real code (not file trees), Multiple diagram layers, Agent-readable output, Works locally, Open source / free. Use ✓ / ✗ / "partial".
     7. Installation — code block with v0.1 commands (clone + pnpm install + pnpm build + pnpm link --global). Below, dimmed-out block labeled "coming in v0.2" showing `npx archmap`.
     8. Screenshots — two placeholder `<div>`s side-by-side for light + dark mode report previews. Correct aspect ratio, labeled, HTML comment telling future-me to replace with real screenshots.
     9. Footer — GitHub link, MIT license, "built by @MisbahAN", year.

   - **Accessibility + responsiveness:** semantic HTML, aria labels on theme toggle, sufficient contrast both modes, keyboard-focusable everything. Must render correctly at 375px, 768px, 1280px, 1920px. No horizontal scroll at any width.

   - **Deliverable:** one or two files (`website/index.html`, optionally `website/styles.css`). Plus any JS needed for the pixel-reveal hero and theme toggle. No build step. External deps: Google Fonts for the typefaces; `landing-effects` via CDN or as a local bundled file (the npm package doesn't need a build step — a single script import is fine).

4. **Do NOT commit** any landing page HTML content itself, the `landing-effects` package, or any other dependency. This prompt produces: the placeholder HTML, the `website/README.md`, and the `docs/landing-page-prompt.md`. That's it.

5. **In the PR description**, include the exact manual Vercel setup steps I need to follow (I'll do this via the Vercel dashboard, not automation):
   - Sign in at vercel.com with GitHub.
   - Add New → Project → Import `MisbahAN/archmap`.
   - Root directory: `website/`.
   - Framework preset: "Other".
   - Build command: (leave empty — static site).
   - Output directory: (leave empty — serves the folder as-is).
   - Click Deploy.
   - After first deploy, go to Settings → Domains → add `archmap.dev` (buy the domain first at Namecheap/Cloudflare/Porkbun if not already owned). Follow the DNS instructions Vercel gives.
   - Settings → Git → confirm "Production Branch" is `main` and "Preview Deployments" is enabled on all branches. This is the default.

PR title `chore: website scaffold + Claude Design prep notes`.

---

## Human workflow — not a Claude Code prompt

After S13 merges:

1. Open **Claude Design** (claude.ai → Create → Design, or whatever the current entry point is).
2. Before anything else, tell Claude Design to install the skill: `Please install the skill at https://github.com/supermemoryai/skills/tree/main/svg-animations before we begin. Use these patterns throughout the build.`
3. Paste the contents of `docs/landing-page-prompt.md` from your repo.
4. Attach `docs/archmap-instructions.md` for context.
5. Iterate. Expect 3–5 rounds. Focus on: the hero (pixel-reveal effect working well), the `archmap.md` differentiator section (this is the single most important visual asset on the page), and the light/dark toggle.
6. When the design is final, copy the generated HTML/CSS/JS into `website/` on a branch named `feature/landing-page`. Commit with `feat(website): build archmap.dev landing page`. Open a PR.
7. Vercel automatically builds a preview of the PR. Verify it looks right on the preview URL at all four breakpoints (375, 768, 1280, 1920).
8. Merge. Vercel auto-promotes to production at `archmap.dev`.

No Claude Code involvement in steps 1–7. Claude Code only scaffolds via S13.

---

# SESSION 6 — `Parser infrastructure`

Opus for O1, Sonnet for S11. Two separate Claude Code sessions because models differ.

## O1 — `feat(core): web-tree-sitter parser infrastructure`

- **Branch:** `feature/parser-infra`
- **Parallelizable:** no
- **Depends on:** S1, S7
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/parser-infra`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Set up the tree-sitter layer. Foundational and subtle.

1. **Dependency:** add `web-tree-sitter`. WASM only — see `docs/archmap-instructions.md` Tech Stack. Decide how to distribute grammar WASM:
   - Ship `.wasm` files in `packages/core/wasm/` (include in `files` allowlist).
   - Download on first run (requires network — bad for airgapped).
   - Peer-depend on grammar packages.

   Pick one, justify. I lean toward bundling.

2. **Loader:** `packages/core/src/parsers/loader.ts` exports:
   - `initParsers(): Promise<void>` — called once per process, memoized.
   - `parse(file: DiscoveredFile): Promise<{ tree: Tree; source: string } | { error: Warning }>` — read + parse + return, or Warning.

3. **Language dispatch:** map `file.language` → `Language` WASM.

4. **Error handling:** parse fail → `{ error: Warning }` kind `parse-error`. Unsupported → kind `unsupported-language`.

5. **Syntax-error tolerance:** tree-sitter produces trees even for broken code (ERROR nodes). Don't treat ERROR nodes as full failure — extractors handle gracefully. Only return `parse-error` if tree-sitter throws or returns no tree.

6. **Per-language stubs:** `parsers/typescript.ts`, `python.ts`, `go.ts`, `csharp.ts`, `cpp.ts`, `java.ts`. Each delegates to loader. Organizational consistency.

7. **Performance:** `initParsers` memoized, safe to call repeatedly.

PR description explains: WASM distribution strategy chosen, concurrency strategy (pool vs spawn), known limitations (no incremental parsing, reparse every file).

PR title `feat(core): web-tree-sitter parser infrastructure`.

---

## S11 — `feat(core): import extractor for TS/JS`

- **Branch:** `feature/ts-import-extractor`
- **Parallelizable:** no (after O1)
- **Depends on:** O1
- **Model:** Sonnet

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/ts-import-extractor`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/extractors/imports.ts` exporting `extractImports(file: DiscoveredFile, ast: Tree, source: string): ImportEdge[]`.

TS/JS patterns:
1. `import X from 'foo'` — static
2. `import { X, Y } from 'foo'` — named
3. `import * as X from 'foo'` — namespace
4. `import 'foo'` — side-effect
5. `import type { X } from 'foo'` — type-only (tracked, classified `static`)
6. `const X = require('foo')` → `kind: 'require'`
7. `import('foo')` → `kind: 'dynamic'`

Relative imports (`./foo`, `../foo`) resolve to absolute paths within project. Skip `tsconfig paths` for v0.1.

Bare specifiers (`express`, `react`) do NOT create `ImportEdge` — they're tracked as external `DependencySpec[]`.

Tree-sitter queries. Handle:
- Path resolves to directory → try `index.ts`, `index.js`.
- No extension → try `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`.
- No resolution → log Warning `extractor-failure`, skip edge.

Python/Go/C#/C++/Java: minimal extractors for `import`, `from ... import`, `#include`, `using`, `package`. Acceptable to miss edges for v0.1 basic languages.

Dispatch based on `file.language`.

PR description: query approach, known-unsupported cases (dynamic `require(variable)`, conditional imports).

PR title `feat(core): import extractor for TS/JS`.

---

# SESSION 7 — `Route and model extraction`

Opus session. Single task — the hardest extractor work in v0.1.

## O2 — `feat(core): route and model extractors for TS/JS`

- **Branch:** `feature/route-model-extractors`
- **Parallelizable:** no
- **Depends on:** O1, S11
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/route-model-extractors`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/extractors/routes.ts` and `packages/core/src/extractors/models.ts`.

### Routes

Export `extractRoutes(file: DiscoveredFile, ast: Tree, source: string): { routes: RouteNode[]; warnings: Warning[] }`.

Detect:

**Express:**
```ts
app.get('/path', handler)
router.post('/path', middleware, handler)
app.all('/path', handler)
```

**Fastify:**
```ts
fastify.get('/path', { schema }, handler)
fastify.route({ method: 'GET', url: '/path', handler })
```

**Next.js App Router:** files `app/**/route.{ts,tsx,js,jsx}` exporting `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`, `HEAD`. Path from file path: `app/users/[id]/route.ts` → `/users/:id`.

**Next.js Pages Router:** files under `pages/api/**`. Method from inspecting default export for `req.method === 'X'`. If absent, `ALL`.

**Koa:** syntactically like Express; identify via imports (`koa-router` vs `express`).

For each route, `RouteNode`:
- `method` uppercased
- `path` as written
- `handlerId` if handler references in-file or imported named function
- `framework` inferred from imports
- `auth` — scan for middleware names (`authenticate`, `requireAuth`, `isAuthenticated`, `passport.authenticate`)
- `validation` — scan for Zod/Yup/Joi (`schema.parse()`, `z.object().parse()`)

Log Warning if path is dynamic (`app.get(variable, handler)`) — skip but record.

### Models

Export `extractModels(file: DiscoveredFile, ast: Tree, source: string): { models: ModelNode[]; warnings: Warning[] }`.

**Prisma:** `.prisma` files. No mature tree-sitter grammar as of writing — verify current state. Regex-based parsing acceptable. Extract model definitions and fields.

**Drizzle ORM:**
```ts
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  orgId: integer('org_id').references(() => orgs.id),
});
```
Detect `pgTable`, `mysqlTable`, `sqliteTable`. Variable name = model name, arg 1 = table name, arg 2 = fields. `.references()` for foreign keys.

**TypeORM:**
```ts
@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;
  @Column()
  email: string;
}
```
Classes with `@Entity()`. `@Column`, `@PrimaryColumn`, `@PrimaryGeneratedColumn` properties. `@OneToMany`, `@ManyToOne`, `@ManyToMany` relationships.

### Both extractors

- Defensive. Queries handle missing expected children.
- Never throw. Failures → Warnings.
- AST node types, not exact text matches.
- Long queries in `.query.ts` files next to extractor.

PR description lists every detected pattern and every known-unsupported pattern.

PR title `feat(core): route and model extractors for TS/JS`.

---

# SESSION 8 — `Graph builder and HTML`

Opus session. Two prompts serially.

## O3 — `feat(core): graph builder stitches it all together`

- **Branch:** `feature/graph-builder`
- **Parallelizable:** no
- **Depends on:** O1, O2, S11, S12, S8
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/graph-builder`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Write `packages/core/src/graph/builder.ts` exporting `buildGraph(projectRoot: string): Promise<AnalysisGraph>`, replacing the earlier stub.

Flow:

1. `walkProject(projectRoot)` → file list.
2. `extractProjectMeta(projectRoot)` → project name.
3. `initParsers()` once.
4. Per file, bounded concurrency via `p-limit` at `os.cpus().length`:
   - `parse(file)` — on error, push Warning, continue.
   - `extractImports` — push edges + warnings.
   - TS/JS only: `extractRoutes`, `extractModels`.
   - Extract exported functions + classes via basic AST walks.
5. `extractDependencies(projectRoot)`.
6. Infer entry points:
   - Every `RouteNode` → `http-route` EntryPoint, label `${method} ${path}`.
   - File matching `main`/`exports` of a `package.json` → `lib-main`.
   - `cli.ts`, `main.ts`, `bin.ts`, or under `bin/` → `cli-main`.
7. Infer file roles:
   - Contains RouteNodes → `route`
   - Contains ModelNodes → `model`
   - Matches entry point → `entry`
   - `*.config.{ts,js}`, `tsconfig.json` → `config`
   - Under `services/`, `lib/`, `utils/` → `service` / `util`
   - Default → `other`
8. Compute `stats`.
9. Return full `AnalysisGraph` with `version: '0.1.0'`, `analyzedAt: new Date().toISOString()`.

Determinism: identical output on identical input. Sort `files` by path, `routes` by method+path, `models` by fileId+name. Deterministic IDs (`<kind>:<path>:<n>`).

Also export `analyze(projectRoot: string): Promise<AnalysisGraph>` — high-level CLI-facing wrapper.

Export from `packages/core/src/index.ts`.

PR title `feat(core): graph builder stitches it all together`.

---

## O4 — `feat(core): HTML renderer and template dynamification`

- **Branch:** `feature/html-renderer`
- **Parallelizable:** no
- **Depends on:** O3, S10
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/html-renderer`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Dynamify `templates/report.html`.

### Part 1 — Placeholders

Replace hard-coded content with `{{TOKEN}}` placeholders:

- `{{PROJECT_NAME}}` — top bar + `<title>`
- `{{ARCHMAP_VERSION}}` — top bar + footer
- `{{ANALYZED_AT}}` — ISO footer timestamp
- `{{STATS_JSON}}` — `{ files, modules, routes, models, dependencies }`
- `{{SYSTEM_ARCH_MERMAID}}` — Mermaid source
- `{{DATA_FLOW_JSON}}` — `Array<{ id, label, mermaidCode, summary }>`
- `{{SCHEMA_MERMAID}}` — ERD Mermaid
- `{{ROUTES_JSON}}` — API surface table
- `{{FILES_JSON}}` — Details files column
- `{{ENTITIES_JSON}}` — Details entities column
- `{{DEPENDENCIES_JSON}}` — Details deps grid
- `{{WARNINGS_JSON}}` — warnings banner (if non-empty)

Each has consuming client-side JS. Vanilla JS, no framework.

### Part 2 — Mermaid styling

Default Mermaid is blocky and ugly. Inject custom theme:

```js
mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  themeVariables: { /* mapped to CSS custom properties per mode */ },
  flowchart: { curve: 'basis', padding: 20 },
  sequence: { actorMargin: 60, mirrorActors: false },
});
```

Map `themeVariables` (`primaryColor`, `primaryBorderColor`, `primaryTextColor`, `lineColor`) to report CSS custom properties. On theme toggle: recompute, `mermaid.initialize(...)`, `mermaid.run()` to re-render.

Nodes: neutral background, subtle 1px border, generous padding, JetBrains Mono ~14px. Purple `#6c5ce7` = accent only (active/selected/one emphasis) — never default fill.

Test: same Mermaid source renders cleanly in both modes after toggle.

### Part 3 — HTML renderer

`packages/core/src/renderers/html.ts` exports `renderHtml(graph: AnalysisGraph, templatePath: string, version: string): Promise<string>`.

1. Read template.
2. Compute placeholder values (use Mermaid renderer from S10).
3. Substitute via `replaceAll`. For JSON, `JSON.stringify(value)` with `</` → `<\/` so `</script>` can't escape.
4. Return HTML.

**Security:** all user-controlled content escaped. `escapeHtml(s)` for text, `safeJson(x)` for script-tag JSON. CodeRabbit will flag unsafe concatenation — take seriously.

Export from `packages/core/src/index.ts`.

PR description lists every placeholder and what populates it.

PR title `feat(core): HTML renderer and template dynamification`.

---

# SESSION 9 — `CLI wiring and smoke test`

Opus session. Two prompts serially.

## O5 — `feat(cli): wire up analyze command end-to-end`

- **Branch:** `feature/cli-analyze`
- **Parallelizable:** no
- **Depends on:** O3, O4, S10, S9
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `feature/cli-analyze`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

Build the CLI entry point.

### `packages/cli/src/commands/analyze.ts`

Export `analyzeCommand(cwd: string): Promise<void>`.

1. Print `archmap v0.1.0`.
2. Print `  Scanning ./<rel path>...`.
3. Call `@archmap/core`'s `analyze(cwd)`.
4. Print `✓` milestones matching CLI Output UX from instructions.
5. `renderJson`, `renderMarkdown`, `renderHtml` in parallel.
6. Write three files to `cwd`: `archmap-report.json`, `archmap.md`, `archmap-report.html`.
7. Print three paths. HTML path via `terminal-link` as clickable `file://` URL (falls back to plain text).
8. Warnings → `⚠ <N> warnings recorded in archmap-report.json` (don't spam).

Template path: ships inside `@archmap/core`. Either resolve via `node_modules/@archmap/core/templates/report.html` or bundle via tsup assets. Justify choice.

Error handling: clean error + `process.exit(1)`. No stack trace unless `DEBUG=archmap*`.

### `packages/cli/src/index.ts`

Commander-based:

```ts
#!/usr/bin/env node
import { Command } from 'commander';
import { analyzeCommand } from './commands/analyze.js';
import pkg from '../package.json' with { type: 'json' };

const program = new Command();
program
  .name('archmap')
  .description('See your codebase architecture.')
  .version(pkg.version);

program
  .command('analyze', { isDefault: true })
  .description('Analyze the current directory and generate reports.')
  .argument('[path]', 'project directory', process.cwd())
  .action(async (path: string) => {
    await analyzeCommand(path);
  });

await program.parseAsync(process.argv);
```

Verify current Commander API.

Stubs for `snapshot`, `diff`, `chat` printing "coming in v0.2/v0.3" and exiting.

### Verification

```sh
pnpm build
pnpm link --global
cd /some/real/typescript/project
archmap
```

Three files generated; HTML looks right; `archmap.md` renders cleanly with Mermaid in VS Code preview.

Document verification steps in PR description.

PR title `feat(cli): wire up analyze command end-to-end`.

---

## O6 — `chore: pnpm-pack smoke test workflow`

- **Branch:** `chore/pack-smoke-test`
- **Parallelizable:** no
- **Depends on:** O5
- **Model:** Opus

> **Branch check:** Before making any changes, run `git branch --show-current`. If the output is `main` or does not match `chore/pack-smoke-test`, stop immediately and tell me I need to create the correct branch first. Do not create the branch yourself. Only proceed once the current branch matches.
>
> **Mode:** Use caveman plugin mode. Option C explanations.
>
> **Scope discipline:** Do exactly what this prompt specifies. Stop at PR open.

The best defense against "works on my machine, breaks when users install it" is to pack the CLI the way npm would and run it against a fixture — before ever publishing. This prompt sets up that smoke test in CI.

1. **Fixture project** at `tests/fixtures/sample-express-app/` — tiny Express app with a couple routes, a Prisma schema, one service, a few imports. Canonical input for smoke-testing archmap.

2. **Smoke test script** at `scripts/smoke-test.sh` (POSIX) + `scripts/smoke-test.ps1` (Windows):
   - `pnpm build` (fresh).
   - `pnpm --filter @archmap/core pack --pack-destination ./scratch/`.
   - `pnpm --filter archmap pack --pack-destination ./scratch/`.
   - Create `./scratch/install-test/`.
   - Install both tarballs into that directory — not from workspace, from tarballs. This is the point: simulate what users get.
   - Run installed CLI against `tests/fixtures/sample-express-app/`.
   - Assert three output files exist.
   - Assert `archmap-report.json` parses as JSON with non-zero `stats.fileCount`, `stats.routeCount`, `stats.modelCount`.
   - Assert `archmap.md` contains `## System architecture` and ```` ```mermaid ``` ````.
   - Assert `archmap-report.html` contains `<title>` with fixture project name.
   - Cleanup `./scratch/`.

3. **Extend CI** — add `smoke` job in `.github/workflows/ci.yml` depending on `build`, matrix over all three OSes, per-OS script. Add `smoke (ubuntu-latest)`, `smoke (macos-latest)`, `smoke (windows-latest)` to branch protection required checks (note in PR description).

4. PR description notes this is the pre-publish gate for v0.2. When publishing starts, add one more check: dry-run publish verifying tarball `files` allowlists include everything needed. Don't implement that yet.

PR title `chore: pnpm-pack smoke test workflow`.

---

# Executing this — what to do, in order

16 Claude Code prompts, plus one Claude Design session you run manually. Here's how to run them without tangles.

## Step 0 — manual setup (do now, before any Claude Code sessions)

1. **Replace `docs/archmap-instructions.md`** with the updated version (the other file in this output).
2. **Commit + push** doc updates directly to `main` (before branch protection is enforced).
3. **Install CodeRabbit** on the repo: [github.com/marketplace/coderabbitai](https://github.com/marketplace/coderabbitai) → Install → select `archmap` repo. Free for public repos.
4. **Verify current Node LTS** at [nodejs.org](https://nodejs.org/) — needed for H2 and S1.
5. **Pick a primary checkout location** — e.g. `~/code/archmap`. Create `~/code/archmap-wt/` as worktree parent.
6. **Create a Vercel account** if you don't have one — you'll need it in Session 5 for the landing page. (You'll set up the Vercel project itself in Session 5, not now.)
7. **Decide on `archmap.dev` domain** — purchase via Namecheap/Cloudflare/Porkbun. Cloudflare is usually cheapest. You can also wait until Session 5; Vercel gives you a free `archmap.vercel.app` URL by default.
8. **Claude Code setup check** — Claude Code Desktop installed, can select Haiku/Sonnet/Opus, caveman plugin activates (or at least the explicit mode instruction is respected in the prompts).
9. **Claude Design access check** — open Claude.ai, confirm you can start a Design session. The landing page in Session 5 is built here, not in Claude Code.

## Step 1 — Session 1 (Haiku, ~20 min)

Three Haiku sessions in three worktrees:

```sh
git worktree add ../archmap-wt/add-license -b chore/add-license
git worktree add ../archmap-wt/add-nvmrc -b chore/add-nvmrc
git worktree add ../archmap-wt/cleanup-scaffold -b chore/cleanup-scaffold
```

Three terminals, `cd` into each, `claude`, paste H1/H2/H3 respectively.

Three PRs appear. Squash merge in any order — no conflicts.

Cleanup:
```sh
cd ~/code/archmap
git worktree remove ../archmap-wt/add-license
git worktree remove ../archmap-wt/add-nvmrc
git worktree remove ../archmap-wt/cleanup-scaffold
git pull
```

## Step 2 — Session 2 (Sonnet, 1-2 hours total)

Serial S1 → S2, then parallel S3/S4/S5/S6.

1. `git checkout -b chore/monorepo-wiring` → Sonnet → S1 → merge.
2. Set basic branch protection in GitHub settings now — "require PR". Status checks come after S4 lands.
3. `git checkout -b chore/lint-and-hooks` → Sonnet → S2 → merge.
4. Fork four worktrees for S3, S4, S5, S6. Four parallel Sonnet sessions.
5. Merge all four as they pass CI.
6. **After S4 merges:** Settings → Branches → Branch protection rules → edit `main` → add required status checks: `lint`, `build (ubuntu-latest)`, `build (macos-latest)`, `build (windows-latest)`, CodeRabbit.

## Step 3 — Session 3 (Sonnet, 20 min)

`git checkout -b feature/graph-types` → Sonnet → S7 → merge.

## Step 4 — Session 4 (Sonnet, 1-2 hours)

Four worktrees in parallel: S8, S9, S10, S12.

```sh
git worktree add ../archmap-wt/file-walker -b feature/file-walker
git worktree add ../archmap-wt/json-renderer -b feature/json-renderer
git worktree add ../archmap-wt/markdown-renderer -b feature/markdown-renderer
git worktree add ../archmap-wt/dep-extractor -b feature/dep-extractor
```

Four Sonnet sessions. Merge in any order.

## Step 5 — Session 5 (Sonnet + Claude Design, ~2-4 hours over a few sittings)

1. `git checkout -b chore/website-scaffold` → Sonnet Claude Code session → run S13 → merge.
2. **Buy `archmap.dev` domain** if you don't already own it (Namecheap, Cloudflare, or Porkbun are all fine; Cloudflare tends to be cheapest and includes free DNS).
3. **Manual Vercel setup** (exact steps in S13's PR description): sign in with GitHub, import repo, root dir `website/`, framework "Other", deploy, add custom domain in Settings → Domains.
4. Confirm Vercel shows the placeholder page live at `archmap.dev`.
5. **Now switch to Claude Design** for the actual landing page build. Follow the human workflow at the bottom of Session 5 in the prompts doc: install the SVG animations skill, paste `docs/landing-page-prompt.md`, attach `docs/archmap-instructions.md` as context, iterate 3-5 rounds.
6. When the design is final, open a PR manually: create branch `feature/landing-page`, drop the Claude Design output into `website/`, commit as `feat(website): build archmap.dev landing page`, push.
7. Vercel auto-builds a preview — verify at all 4 breakpoints.
8. Merge. Vercel promotes to production at `archmap.dev`.

## Step 6 — Session 6 (Opus then Sonnet)

1. `git checkout -b feature/parser-infra` → Opus → O1 → merge.
2. `git checkout -b feature/ts-import-extractor` → Sonnet → S11 → merge.

## Step 7 — Session 7 (Opus, ~2 hours)

`git checkout -b feature/route-model-extractors` → Opus → O2 → merge.

Longest single task in v0.1. Review the PR carefully — extractors have the most surface area for subtle bugs.

## Step 8 — Session 8 (Opus, serial)

1. `git checkout -b feature/graph-builder` → Opus → O3 → merge.
2. `git checkout -b feature/html-renderer` → Opus → O4 → merge.

## Step 9 — Session 9 (Opus, serial)

1. `git checkout -b feature/cli-analyze` → Opus → O5 → merge.
2. `git checkout -b chore/pack-smoke-test` → Opus → O6 → merge.

## Step 10 — dogfooding

After O6 merges, v0.1 is feature-complete. Before calling it done:

1. Run `archmap` on 5-10 real TypeScript repos (mix: Express API, Next.js app, Nest.js service, CLI tool, monorepo).
2. For each: open HTML, review `archmap.md`, check JSON warnings.
3. Triage each issue: bug (open GitHub issue labeled `v0.1-polish`), known limitation (document in README), or acceptable.
4. Cut a v0.1-polish milestone. Fix bugs. Re-dogfood.

Only after dogfooding passes is v0.1 "done." Then start v0.2 (Vitest, AI provider abstraction, `--ai` flag, npm publishing workflow).

---

# Notes on Claude Code Desktop

- If caveman isn't auto-activating in Desktop, the explicit `Use caveman plugin mode` instruction in every prompt preamble is the backup.
- You can't auto-route prompts by difficulty within a single session — pick the model when opening the session. The grouping above keeps each session on one model.
- If a session drops context or goes sideways, the conventional-commits summary at the top of each prompt is enough to restart fresh.
- Never generate `.md` or doc files unless the prompt explicitly asks (S6 writes README, H1 writes LICENSE, O7 writes landing page inline docs — that's the whole list).
