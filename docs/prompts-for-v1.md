# prompts-for-v1.md

Task-level prompts for building archmap v0.1. Each prompt is the minimum brief Claude Code needs to execute one task on one branch.

## How to use this document

**Every session starts by pasting three things, in this order, as one message:**

1. The full contents of `docs/claude-code-preamble.md` — sets role, rules, commit + PR conventions, branch discipline. Same block every time.
2. The ticket line: `Ticket: #<N> — <exact issue title from the GitHub project board>`
3. The task-specific prompt from this document.

Example message you'd paste into Claude Code:

```
<paste docs/claude-code-preamble.md here>

Ticket: #3 — chore: add LICENSE file

<paste the H1 prompt body from this document>
```

Don't paste this full prompts doc into any session. Don't paste the full instructions doc. The preamble handles navigation; the task prompt handles specifics.

**Model tier:** Haiku for mechanical tasks, Sonnet for implementation, Opus for subtle/architectural work. Pick the tier before opening Claude Code. Don't use Opus for file renames; don't use Haiku for the graph builder.

**Parallelism:** each prompt states whether it can run in parallel with others via git worktrees. Parallelize only when tasks touch different files.

**Worktree quick reference:**

```sh
# Create a worktree on a new branch
git worktree add ../archmap-wt/feature-xyz -b feature/xyz
cd ../archmap-wt/feature-xyz
claude

# After the PR merges
cd ~/code/archmap
git worktree remove ../archmap-wt/feature-xyz
```

## Session map

| # | Session title | Model | Prompts | Can parallelize? |
|---|---|---|---|---|
| 0 | `Project board bootstrap` | Haiku | H0 | no — one-time setup |
| 1 | `Haiku scaffold cleanup` | Haiku | H1, H2, H3 | yes, all 3 in worktrees |
| 2 | `Monorepo + tooling foundation` | Sonnet | S1 → S2 → S3, S4, S5, S6 | S3/S4/S5/S6 after S2 |
| 3 | `Graph types and stubs` | Sonnet | S7 | no — single foundational task |
| 4 | `Walker and simple renderers` | Sonnet | S8, S9, S10, S12 | yes, all 4 in worktrees |
| 5 | `Landing page prep for Claude Design` | Sonnet | S13 + Claude Design workflow | no |
| 6 | `Parser infrastructure` | Opus / Sonnet | O1 → S11 | S11 waits on O1 |
| 7 | `Route and model extraction` | Opus | O2 | no |
| 8 | `Graph builder and HTML` | Opus | O3 → O4 | no, O4 needs O3 |
| 9 | `CLI wiring and smoke test` | Opus | O5 → O6 | no |

---

# SESSION 0 — `Project board bootstrap`

One-time setup. Creates the 22 GitHub issues for v0.1 and adds them to the pre-existing `archmap v0.1` project board. The board itself, its columns, workflows, and the `v0.1.0` milestone must already exist before running this — see the Step 0 setup instructions at the bottom of this document for the manual GitHub UI steps.

## H0 — `chore: create v0.1 issues and add to board`

- **Branch:** `main` (read-only — this session uses `gh` CLI only, doesn't commit code)
- **Parallelizable:** no — one-time setup
- **Model:** Haiku
- **Do not open the PR.** This task creates no commits, no PRs.

When you paste this, include this exception line with the ticket line in the preamble:

```
Ticket: N/A — one-time bootstrap, no issue tracking itself
Exception: this task runs on main and creates no commits. Skip the branch check.
```

Then paste the task below:

---

Create GitHub issues for archmap v0.1 and add them to the existing project board. All operations via the `gh` CLI (already authenticated via `gh auth status`). Do not commit anything. Do not push anything. Do not modify files in the working directory.

### Step 1 — Verify prerequisites

Run these and confirm each:

- `gh auth status` — authenticated as `MisbahAN`.
- `gh repo view MisbahAN/archmap` — repo exists and is accessible.
- `gh milestone list --repo MisbahAN/archmap` — the `v0.1.0` milestone exists. If it doesn't, stop and tell Misbah to create it in the GitHub UI.
- `gh project list --owner MisbahAN` — a project titled `archmap v0.1` exists. Record its project number. If it doesn't exist, stop and tell Misbah to create it.

If any prerequisite fails, stop. Do not create anything until they all pass.

### Step 2 — Create labels

For each label below, check existence with `gh label list --repo MisbahAN/archmap` first. Create only the missing ones via `gh label create`.

- `tier:haiku` — color `d4edda`, description `Mechanical task — no design judgment`
- `tier:sonnet` — color `cce5ff`, description `Implementation — pattern-driven`
- `tier:opus` — color `f8d7da`, description `Subtle / architectural work`
- `area:core` — color `e0e0e0`
- `area:cli` — color `e0e0e0`
- `area:website` — color `e0e0e0`
- `area:ci` — color `e0e0e0`
- `area:docs` — color `e0e0e0`
- `session:1` through `session:9` — each color `fff3cd`

### Step 3 — Create 22 issues

Each issue:
- Title is exactly the conventional-commit summary from the table below.
- Body: two lines. First line: a one-sentence description of what the task produces. Second line: `See: docs/prompts-for-v1.md § <prompt ID>`.
- Labels: tier + area + session.
- Milestone: `v0.1.0`.

Use `gh issue create` per issue. Capture each issue number as it's created — you'll need them for Step 4.

| # | Title | Tier | Area | Session |
|---|---|---|---|---|
| H1 | `chore: add LICENSE file` | haiku | docs | 1 |
| H2 | `chore: pin node version` | haiku | ci | 1 |
| H3 | `chore: clean up scaffolded file names` | haiku | core | 1 |
| S1 | `chore: wire up pnpm workspace + turborepo + tsconfig` | sonnet | ci | 2 |
| S2 | `chore: set up biome + husky + lint-staged` | sonnet | ci | 2 |
| S3 | `chore: add changesets` | sonnet | ci | 2 |
| S4 | `chore: add CI workflow with OS matrix` | sonnet | ci | 2 |
| S5 | `chore: add CodeRabbit config` | sonnet | ci | 2 |
| S6 | `docs: write v0.1 README` | sonnet | docs | 2 |
| S7 | `feat(core): scaffold graph types and shared interfaces` | sonnet | core | 3 |
| S8 | `feat(core): file walker with gitignore support` | sonnet | core | 4 |
| S9 | `feat(core): JSON renderer` | sonnet | core | 4 |
| S10 | `feat(core): markdown + mermaid renderers` | sonnet | core | 4 |
| S12 | `feat(core): dependency extractor from package.json` | sonnet | core | 4 |
| S13 | `chore: website scaffold + Claude Design prep notes` | sonnet | website | 5 |
| O1 | `feat(core): web-tree-sitter parser infrastructure` | opus | core | 6 |
| S11 | `feat(core): import extractor for TS/JS` | sonnet | core | 6 |
| O2 | `feat(core): route and model extractors for TS/JS` | opus | core | 7 |
| O3 | `feat(core): graph builder stitches it all together` | opus | core | 8 |
| O4 | `feat(core): HTML renderer and template dynamification` | opus | core | 8 |
| O5 | `feat(cli): wire up analyze command end-to-end` | opus | cli | 9 |
| O6 | `chore: pnpm-pack smoke test workflow` | opus | ci | 9 |

### Step 4 — Add all 22 issues to the `archmap v0.1` project board

Use `gh project item-add` with the project number from Step 1. Each issue goes into `Todo` by default (the project's `Auto-add to project` workflow should handle this automatically if configured, but explicit `item-add` is a safety net).

### Step 5 — Print summary

Report:
- Labels created (count)
- Issues created (count, should be 22)
- Milestone: `v0.1.0`
- Project URL
- Any prerequisites that were missing (if none, say so)

If any step fails, stop and report the failure with the exact `gh` error message. Do not retry blindly. Do not proceed past a failure.

**Do not commit, push, or modify any file in the working directory.**

---

# SESSION 1 — `Haiku scaffold cleanup`

Open a Haiku session. Run H1, H2, H3 in three parallel worktrees.

## H1 — `chore: add LICENSE file`

- **Branch:** `chore/add-license`
- **Parallelizable:** yes

Add an MIT LICENSE file at the repo root with copyright line `Copyright (c) 2025 Misbah Ahmed Nauman`. Use the standard MIT license text verbatim. Do not create any other files. Do not modify `README.md`.

PR title: `chore: add LICENSE file`.

---

## H2 — `chore: pin node version`

- **Branch:** `chore/add-nvmrc`
- **Parallelizable:** yes

Create `.nvmrc` at the repo root pinning the current Node.js LTS major version as a bare string (verify current LTS at nodejs.org before committing). Also add `engines.node` to the root `package.json` with the same major version (e.g. `">=22"`).

PR title: `chore: pin node version`.

---

## H3 — `chore: clean up scaffolded file names`

- **Branch:** `chore/cleanup-scaffold`
- **Parallelizable:** yes

Clean up leftover scaffolding before real package setup:

1. Rename `packages/cli/src/app.js` to `packages/cli/src/index.ts` with contents `export {};` only.
2. Under `packages/core/src/`, ensure folders exist: `parsers/`, `extractors/`, `graph/`, `renderers/`, `ai/providers/`. Each gets an `index.ts` containing `export {};`.
3. Add `packages/core/src/index.ts` with `export {};`.
4. Delete any `.gitkeep` files — no longer needed.

No real logic. No dependencies. No changes to `package.json`.

PR title: `chore: clean up scaffolded file names`.

---

# SESSION 2 — `Monorepo + tooling foundation`

Sonnet session. Start with S1 (blocking). After S2 merges, fork S3/S4/S5/S6 into parallel worktrees.

## S1 — `chore: wire up pnpm workspace + turborepo + tsconfig`

- **Branch:** `chore/monorepo-wiring`
- **Parallelizable:** no — everything downstream depends on this
- **Depends on:** H3

Set up foundational monorepo wiring. Read `docs/archmap-instructions.md` § `Tech Stack` and § `Monorepo Structure` first.

1. **Root `package.json`:**
   - `"private": true`, `"type": "module"`, `"packageManager": "pnpm@<latest stable>"`, `"engines": { "node": ">=22" }` (or whatever `.nvmrc` says).
   - Scripts: `build` (turbo), `typecheck` (turbo), `biome:check`, `biome:fix`, `changeset`, `changeset:version`.
   - Dev deps: `turbo`, `typescript`, `@biomejs/biome`, `@changesets/cli`, `tsup`, `husky`, `lint-staged`.

2. **`pnpm-workspace.yaml`** — `packages/*` as workspaces.

3. **`turbo.json`** — `build` and `typecheck` with correct `dependsOn` and outputs (`dist/**`).

4. **Root `tsconfig.json`** — `strict: true`, `noUncheckedIndexedAccess: true`, `target: ESNext`, `module: ESNext`, `moduleResolution: Bundler`, `esModuleInterop: true`, `skipLibCheck: true`, `declaration: true`, `declarationMap: true`.

5. **`packages/core/package.json`** — name `@archmap/core`, version `0.1.0`, `type: module`, exports → `dist/index.js`, build/typecheck scripts. `"files": ["dist", "templates", "wasm", "README.md", "LICENSE"]`.

6. **`packages/core/tsconfig.json`** — extends root, `include: ["src"]`, `outDir: "dist"`.

7. **`packages/core/tsup.config.ts`** — entry `src/index.ts`, format `esm`, `dts: true`, `clean: true`, `sourcemap: true`.

8. **`packages/cli/package.json`** — name `archmap`, version `0.1.0`, `type: module`, `bin: { archmap: "dist/index.js" }`, dep on `@archmap/core: workspace:*`, build/typecheck scripts. `"files": ["dist", "README.md", "LICENSE"]`.

9. **`packages/cli/tsconfig.json`** — extends root, `include: ["src"]`.

10. **`packages/cli/tsup.config.ts`** — entry `src/index.ts`, format `esm`, `dts: false`, `banner: { js: "#!/usr/bin/env node" }`, `clean: true`.

After wiring, verify `pnpm install && pnpm build && pnpm typecheck` all pass. Explain in the PR body any non-obvious choice (e.g. `moduleResolution: Bundler` vs `NodeNext`).

PR title: `chore: wire up pnpm workspace + turborepo + tsconfig`.

---

## S2 — `chore: set up biome + husky + lint-staged`

- **Branch:** `chore/lint-and-hooks`
- **Parallelizable:** no
- **Depends on:** S1

Configure Biome and pre-commit hooks.

1. **`biome.json`:** formatter (2-space indent, single quotes, semicolons as-needed, trailing commas `all`, 100 char line width). Linter (recommended + `correctness/noUnusedImports`, `suspicious/noExplicitAny` error, `style/useImportType` error). Exclude `dist/**`, `node_modules/**`, `templates/**`, `*.md`.

2. **Husky:** add `"prepare": "husky"` to root `package.json`, run `pnpm install`, create `.husky/pre-commit` with `pnpm lint-staged`.

3. **`lint-staged` in root `package.json`:**
   ```json
   "lint-staged": {
     "*.{ts,tsx,js,jsx,json}": ["biome check --write --no-errors-on-unmatched"]
   }
   ```

4. **Verify** with a dummy commit: make an ugly-formatted TS file, stage, commit — Husky should reformat and commit clean. Undo the test change before finishing.

PR title: `chore: set up biome + husky + lint-staged`.

---

## S3 — `chore: add changesets`

- **Branch:** `chore/add-changesets`
- **Parallelizable:** yes (after S2)
- **Depends on:** S1

1. `pnpm changeset init` — creates `.changeset/config.json`.
2. Edit config: `access: "public"`, `baseBranch: "main"`, `changelog: "@changesets/cli/changelog"`.
3. Add a placeholder `.changeset/*.md` for "initial v0.1.0 scaffolding", minor bump for both `@archmap/core` and `archmap`.
4. Confirm scripts in root `package.json`: `"changeset": "changeset"`, `"changeset:version": "changeset version && pnpm install --lockfile-only"`.
5. In the PR body, describe the v0.2 release flow (no release workflow in v0.1 yet).

PR title: `chore: add changesets`.

---

## S4 — `chore: add CI workflow with OS matrix`

- **Branch:** `chore/ci-workflow`
- **Parallelizable:** yes (after S2)
- **Depends on:** S1, S2

Create `.github/workflows/ci.yml`. Primary defense against platform-specific bugs — tested on three OSes.

**`lint` job** (`ubuntu-latest`): checkout, setup pnpm (`pnpm/action-setup` pinned by version or SHA), setup Node from `.nvmrc` with `cache: 'pnpm'`, `pnpm install --frozen-lockfile`, `pnpm biome:check`.

**`build` job** (matrix: `ubuntu-latest`, `macos-latest`, `windows-latest`, `fail-fast: false`): same setup, `pnpm typecheck`, `pnpm build`.

Workflow-level `concurrency: { group: 'ci-${{ github.ref }}', cancel-in-progress: true }`.

Do not matrix over Node versions. Do not add a release workflow. Do not add caching beyond what `setup-node` provides.

In the PR body, list the branch-protection rules Misbah needs to configure manually in repo Settings → Branches after this merges.

PR title: `chore: add CI workflow with OS matrix`.

---

## S5 — `chore: add CodeRabbit config`

- **Branch:** `chore/coderabbit-config`
- **Parallelizable:** yes (after S1)
- **Depends on:** S1

Create `.coderabbit.yml` at the repo root. Look up the current CodeRabbit config schema at `coderabbit.ai/docs/getting-started/configure-coderabbit` before writing.

- **Review profile:** `chill`.
- **Path-based instructions:**
  - `packages/core/src/extractors/**`: "Review as a senior compiler/parser engineer. Flag assumptions about AST node shape that aren't defensively handled. Flag silent data-drops."
  - `packages/core/src/renderers/**`: "Flag XSS-unsafe string concatenation in HTML output. Flag inconsistencies between html/markdown/json renderers."
  - `packages/cli/src/**`: "Flag `process.exit` without a clear error first. Flag hardcoded paths."
  - `.github/workflows/**`: "Flag any action pinned to `@latest` or `@main` instead of a version or SHA."
- **Ignore paths:** `dist/**`, `**/*.md`, `templates/**`, `.changeset/**`.
- **Tone:** professional, terse, no emojis.
- **Custom prompt addendum:** "This is archmap, a CLI for static codebase analysis. Prioritize: (1) architectural consistency across the monorepo, (2) defensive handling of parser failures, (3) reusable patterns, (4) deprecated Node or npm APIs, (5) inconsistencies with `docs/archmap-instructions.md`. Assume the reviewer is a senior FAANG engineer — pattern recognition matters more than line-by-line nits."

No auto-approval. No summary comments on every PR. Inline comments enabled.

**Note for the PR body:** CodeRabbit's free tier only activates on public repos. If the repo is still private at merge time, CodeRabbit won't run on PRs yet — but the config is ready for when Misbah flips the repo public.

PR title: `chore: add CodeRabbit config`.

---

## S6 — `docs: write v0.1 README`

- **Branch:** `docs/v0-1-readme`
- **Parallelizable:** yes (after S1)

Write `README.md` at repo root. Read `docs/archmap-instructions.md` first.

1. `# archmap` + tagline: "see your codebase's architecture — open source, local-first, AI-agent-friendly."
2. 3–4 sentences on what archmap is and why. Mention tree-sitter, `archmap.md`, local-first, MIT.
3. **Install** — v0.1 commands (clone + `pnpm install` + `pnpm build` + `pnpm link --global`).
4. **Usage** — terminal output block from the instructions doc.
5. **What archmap generates** — three bullets (HTML, markdown, JSON).
6. **Why `archmap.md`?** — agent-readable differentiator.
7. **Language support** — full vs basic.
8. **Roadmap** — v0.2 → v0.5 condensed.
9. **Contributing** — link to `docs/archmap-instructions.md`.
10. **License** — `MIT. See [LICENSE](./LICENSE).`

Under 150 lines. No badges. No screenshots. No `npx archmap` (not available in v0.1).

PR title: `docs: write v0.1 README`.

---

# SESSION 3 — `Graph types and stubs`

Sonnet session. Single task, blocking.

## S7 — `feat(core): scaffold graph types and shared interfaces`

- **Branch:** `feature/graph-types`
- **Parallelizable:** no
- **Depends on:** S1

Define TypeScript interfaces for the analysis graph. Every extractor produces nodes/edges, every renderer consumes this graph.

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

Re-export from `packages/core/src/index.ts`.

Also create `packages/core/src/graph/builder.ts` exporting `createEmptyGraph(project: { name: string; root: string }): AnalysisGraph` returning a zeroed graph.

In the PR body: why discriminated unions, why `id` strings instead of object references, why `version: '0.1.0'` literal.

PR title: `feat(core): scaffold graph types and shared interfaces`.

---

# SESSION 4 — `Walker and simple renderers`

Sonnet session. Four parallel worktrees.

## S8 — `feat(core): file walker with gitignore support`

- **Branch:** `feature/file-walker`
- **Parallelizable:** yes
- **Depends on:** S7

`packages/core/src/walker.ts` exports `walkProject(root: string): Promise<DiscoveredFile[]>` where `DiscoveredFile` is `{ path: string; language: string; size: number }`.

1. `globby` with `gitignore: true` (respects nested `.gitignore` too).
2. Additionally ignore: `node_modules/**`, `dist/**`, `.git/**`, `.turbo/**`, `.next/**`, `.vercel/**`, `coverage/**`, `*.min.js`, `*.min.css`, files > 1 MB.
3. Language by extension:
   - `.ts`, `.tsx` → `typescript`
   - `.js`, `.jsx`, `.mjs`, `.cjs` → `javascript`
   - `.py` → `python`
   - `.go` → `go`
   - `.cs` → `csharp`
   - `.cpp`, `.cc`, `.cxx`, `.hpp`, `.h` → `cpp`
   - `.java` → `java`
   - Else → skip.
4. Sort by path (deterministic).

Pure function. Export from `packages/core/src/index.ts`.

PR title: `feat(core): file walker with gitignore support`.

---

## S9 — `feat(core): JSON renderer`

- **Branch:** `feature/json-renderer`
- **Parallelizable:** yes
- **Depends on:** S7

`packages/core/src/renderers/json.ts` exports `renderJson(graph: AnalysisGraph): string`.

1. 2-space pretty-printed JSON.
2. Deterministic key sorting — byte-identical output on same input. Use `json-stable-stringify` or write ~20-line recursive helper. Justify in PR body.
3. Arrays stay in original order.

Export from `packages/core/src/index.ts`.

PR title: `feat(core): JSON renderer`.

---

## S10 — `feat(core): markdown + mermaid renderers`

- **Branch:** `feature/markdown-renderer`
- **Parallelizable:** yes
- **Depends on:** S7

`packages/core/src/renderers/markdown.ts` exports `renderMarkdown(graph: AnalysisGraph, version: string): string`. Output follows `docs/archmap-instructions.md` § "The archmap.md Artifact" exactly:

1. `# <project name>`
2. 1–2 sentence factual summary from the graph.
3. `## Stats` — files, modules, routes, models, deps.
4. `## System architecture` — Mermaid fenced block.
5. `## Data flow` — one Mermaid sequence diagram per entry point, `### <label>` subheadings.
6. `## Schema` — Mermaid `erDiagram`. If zero models, "No database models detected."
7. `## API surface` — markdown table. If zero routes, "No API routes detected."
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

No style theming in Mermaid source itself — HTML report injects themes.

Export both from `packages/core/src/index.ts`.

PR title: `feat(core): markdown + mermaid renderers`.

---

## S12 — `feat(core): dependency extractor from package.json`

- **Branch:** `feature/dep-extractor`
- **Parallelizable:** yes
- **Depends on:** S7

`packages/core/src/extractors/config.ts` exports:
- `extractDependencies(projectRoot: string): Promise<DependencySpec[]>`
- `extractProjectMeta(projectRoot: string): Promise<{ name: string }>`

`extractDependencies`:
1. Read `<root>/package.json`. Missing → return `[]`.
2. Parse safely — malformed → log Warning, return `[]`.
3. `dependencies`, `peerDependencies`, `optionalDependencies` → `dev: false`.
4. `devDependencies` → `dev: true`.
5. `version` is the raw spec string.
6. Dedupe (prod wins on collision).
7. Sort alphabetically.

`extractProjectMeta`: reads `name`. Fallback to `path.basename(projectRoot)`.

Export from `packages/core/src/index.ts`.

PR title: `feat(core): dependency extractor from package.json`.

---

# SESSION 5 — `Landing page prep for Claude Design`

The landing page is built in **Claude Design**, not Claude Code. This session has one Claude Code prep prompt; the actual page is generated in a Claude Design session you run manually.

## S13 — `chore: website scaffold + Claude Design prep notes`

- **Branch:** `chore/website-scaffold`
- **Parallelizable:** yes
- **Depends on:** S1
- **Model:** Sonnet

Prepare the `website/` folder for a later Claude Design session. Do NOT write the landing page itself.

1. **Placeholder `website/index.html`:** one line `<h1>archmap — coming soon</h1>` with minimal inline dark-background styles. Vercel deploys this as the initial placeholder.

2. **`website/README.md`** — operator notes:
   - This folder contains the `archmap.dev` landing page, generated in Claude Design.
   - Deployment is manual via the Vercel dashboard (no `vercel.json`, no CI workflow).
   - To update: open Claude Design, generate new HTML/CSS/JS, paste into `website/`, commit, push. Vercel auto-deploys previews on PRs and production on merge to main.
   - External deps: `landing-effects` (github.com/Dhravya/landing-effects, `npm i landing-effects`) provides the ASCII renderer and `createPixelReveal` effect for the hero.
   - SVG animation patterns: prefer stroke-draw and pulse effects from supermemoryai/skills/svg-animations. SMIL > CSS keyframes when SVGs might be loaded via `<img>`.

3. **`docs/landing-page-prompt.md`** — ready-to-paste brief for Claude Design. Contents:

   **Context:** "I'm building archmap, an open-source CLI that analyzes codebases and generates an interactive HTML report plus an agent-readable markdown summary. Full project instructions are in the attached `docs/archmap-instructions.md`. I need a single-page landing site for `archmap.dev`."

   **Before building:** "Install the skill at https://github.com/supermemoryai/skills/tree/main/svg-animations before we begin. Use these patterns throughout the build (stroke-draw, SMIL animations, shape morphing, pulsing glows)."

   **Aesthetic:** "Look at supermemory.ai, cluely.com, mintlify.com, raycast.com. Minimal, typography-forward, generous whitespace. No gradients, glassmorphism, neon, or glow. Purple `#6c5ce7` as the only accent color, used sparingly — hero CTA and one or two emphasis points. JetBrains Mono for code/wordmark, Inter or DM Sans for body. Light AND dark mode both first-class; toggle in top nav; respects `prefers-color-scheme`; persists in `localStorage`."

   **Hero:** "Use the `landing-effects` npm package (github.com/Dhravya/landing-effects). Import `createPixelReveal` for a canvas hero element with `glitchRegion: 1/3`. The hero image should be a stylized ASCII/glyph rendering of an architecture diagram (circles + connecting lines) so it reinforces what the tool does."

   **Positioning philosophy** (from Dhravya Shah's supermemory rebuild thread): "Cohesive positioning is more important than pretty design in early days. Say clearly 'here's what archmap does.' No marketing speak. State the problem, state the solution, show the output. Target audience: developers who use AI coding assistants."

   **Sections:**
   1. Top nav — `archmap` wordmark (JetBrains Mono), theme toggle, GitHub link (github.com/MisbahAN/archmap).
   2. Hero — one-line headline, two-line subhead, terminal block showing `$ archmap` output (exact text from `docs/archmap-instructions.md` § CLI Output UX). Two CTAs: "Install" (primary purple), "Star on GitHub" (secondary outline). Pixel-reveal canvas to the right.
   3. The problem — two sentences. "AI writes your code. Does your AI assistant understand the architecture? Right now, it doesn't — it just greps."
   4. What archmap does — three columns (no cards, typography + subtle dividers): parses real code with tree-sitter, generates four diagram layers, emits `archmap.md`.
   5. The `archmap.md` differentiator — two-column narrative + ~30–40 line syntax-highlighted mock of `archmap.md` content (header + ```` ```mermaid ```` fenced block + API surface table). This is the most important section on the page.
   6. Comparison table — archmap vs GitDiagram vs Swark vs CodeViz. Rows: Parses real code (not file trees), Multiple diagram layers, Agent-readable output, Works locally, Open source / free. Use ✓ / ✗ / "partial".
   7. Installation — v0.1 commands (clone + pnpm install + pnpm build + pnpm link). Below, dimmed "coming in v0.2" block with `npx archmap`.
   8. Screenshots — two placeholder divs side-by-side (light + dark mode report previews). HTML comment: "replace with real screenshots once v0.1 generates a report."
   9. Footer — GitHub link, MIT license, "built by @MisbahAN", year.

   **Accessibility:** semantic HTML, aria labels on the theme toggle, sufficient contrast in both modes, keyboard-focusable.
   **Responsiveness:** correct at 375px, 768px, 1280px, 1920px. No horizontal scroll at any width.
   **Deliverable:** `website/index.html`, optionally `website/styles.css`, plus any JS for pixel-reveal + theme toggle. No build step.

4. **Do NOT commit** landing page HTML content, the `landing-effects` package, or any framework dependency. This task only produces: the placeholder HTML, `website/README.md`, `docs/landing-page-prompt.md`.

5. **In the PR body**, include the exact manual Vercel setup steps:
   - Sign in at vercel.com with GitHub.
   - Add New → Project → Import `MisbahAN/archmap`.
   - Root directory: `website/`.
   - Framework preset: "Other".
   - Build command + Output directory: leave empty.
   - Click Deploy.
   - Settings → Domains → add `archmap.dev` (buy the domain first at Cloudflare/Namecheap/Porkbun if not already owned). Follow the DNS instructions Vercel gives.
   - Settings → Git → confirm "Production Branch" is `main` and preview deployments enabled on all branches (default).

PR title: `chore: website scaffold + Claude Design prep notes`.

---

## Human workflow — not a Claude Code prompt

After S13 merges:

1. Open Claude Design (claude.ai → Create → Design).
2. First message: `Please install the skill at https://github.com/supermemoryai/skills/tree/main/svg-animations before we begin.`
3. Paste the contents of `docs/landing-page-prompt.md`.
4. Attach `docs/archmap-instructions.md` for context.
5. Iterate 3–5 rounds. Focus on: the hero (pixel-reveal working well), the `archmap.md` differentiator section, the light/dark toggle.
6. When the design is final, create branch `feature/landing-page` in your repo, drop the Claude Design output into `website/`, commit as `feat(website): build archmap.dev landing page`, push, open a PR manually (this is the one case where you open the PR yourself).
7. Vercel builds a preview of the PR. Verify at all four breakpoints.
8. Merge. Vercel promotes to production at `archmap.dev`.

---

# SESSION 6 — `Parser infrastructure`

Opus for O1, Sonnet for S11. Two separate sessions because the models differ.

## O1 — `feat(core): web-tree-sitter parser infrastructure`

- **Branch:** `feature/parser-infra`
- **Parallelizable:** no
- **Depends on:** S1, S7
- **Model:** Opus

Set up the tree-sitter layer.

1. **Dependency:** add `web-tree-sitter`. WASM only (see `docs/archmap-instructions.md` Tech Stack). Decide grammar WASM distribution:
   - Ship `.wasm` in `packages/core/wasm/` (include in `files` allowlist).
   - Download on first run (bad for airgapped).
   - Peer-depend on grammar packages.

   Justify your choice. Leaning toward bundling.

2. **Loader `packages/core/src/parsers/loader.ts`:**
   - `initParsers(): Promise<void>` — called once per process, memoized.
   - `parse(file: DiscoveredFile): Promise<{ tree: Tree; source: string } | { error: Warning }>` — read + parse + return, or Warning.

3. **Language dispatch:** `file.language` → `Language` WASM.

4. **Error handling:** parse fail → `parse-error`. Unsupported → `unsupported-language`.

5. **Syntax-error tolerance:** tree-sitter produces trees with ERROR nodes for broken code. Don't treat ERROR nodes as full failure — extractors handle gracefully. Only `parse-error` if tree-sitter throws or returns no tree.

6. **Per-language stubs:** `parsers/typescript.ts`, `python.ts`, `go.ts`, `csharp.ts`, `cpp.ts`, `java.ts`. Each delegates to loader.

7. **Performance:** `initParsers` memoized, safe to call repeatedly.

In the PR body: WASM strategy chosen, concurrency strategy (pool vs spawn), known limitations.

PR title: `feat(core): web-tree-sitter parser infrastructure`.

---

## S11 — `feat(core): import extractor for TS/JS`

- **Branch:** `feature/ts-import-extractor`
- **Parallelizable:** no
- **Depends on:** O1
- **Model:** Sonnet

`packages/core/src/extractors/imports.ts` exports `extractImports(file: DiscoveredFile, ast: Tree, source: string): ImportEdge[]`.

TS/JS patterns:
1. `import X from 'foo'` — static
2. `import { X, Y } from 'foo'` — named
3. `import * as X from 'foo'` — namespace
4. `import 'foo'` — side-effect
5. `import type { X } from 'foo'` — type-only (classified `static`)
6. `const X = require('foo')` → `kind: 'require'`
7. `import('foo')` → `kind: 'dynamic'`

Relative imports resolve to absolute paths within the project. Skip `tsconfig paths` for v0.1.

Bare specifiers do NOT create `ImportEdge` — they're in `DependencySpec[]`.

Handle:
- Path resolves to directory → try `index.ts`, `index.js`.
- No extension → try `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`.
- No resolution → log `Warning` kind `extractor-failure`, skip edge.

Python/Go/C#/C++/Java: minimal extractors for `import`, `from ... import`, `#include`, `using`, `package`. Acceptable to miss edges.

Dispatch by `file.language`.

In the PR body: query approach, known-unsupported cases.

PR title: `feat(core): import extractor for TS/JS`.

---

# SESSION 7 — `Route and model extraction`

Opus session. The hardest extractor work in v0.1.

## O2 — `feat(core): route and model extractors for TS/JS`

- **Branch:** `feature/route-model-extractors`
- **Parallelizable:** no
- **Depends on:** O1, S11
- **Model:** Opus

Write `packages/core/src/extractors/routes.ts` and `packages/core/src/extractors/models.ts`.

### Routes

Export `extractRoutes(file, ast, source): { routes: RouteNode[]; warnings: Warning[] }`.

**Express:** `app.get('/path', handler)`, `router.post('/path', middleware, handler)`, `app.all(...)`.

**Fastify:** `fastify.get('/path', { schema }, handler)`, `fastify.route({ method, url, handler })`.

**Next.js App Router:** files `app/**/route.{ts,tsx,js,jsx}` exporting `GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD`. Path from file path: `app/users/[id]/route.ts` → `/users/:id`.

**Next.js Pages Router:** files under `pages/api/**`. Method from inspecting default export for `req.method === 'X'`. Absent → `ALL`.

**Koa:** syntactically like Express; identify via imports (`koa-router` vs `express`).

For each route, `RouteNode`:
- `method` uppercased
- `path` as written
- `handlerId` if handler references in-file or imported named function
- `framework` inferred from imports
- `auth` — scan for `authenticate`, `requireAuth`, `isAuthenticated`, `passport.authenticate`
- `validation` — scan for `schema.parse()`, `z.object().parse()`, Yup, Joi

Log Warning if path is dynamic (`app.get(variable, handler)`) — skip but record.

### Models

Export `extractModels(file, ast, source): { models: ModelNode[]; warnings: Warning[] }`.

**Prisma:** `.prisma` files. Verify current tree-sitter grammar state — if immature, regex parsing acceptable. Extract models and fields.

**Drizzle ORM:** detect `pgTable`, `mysqlTable`, `sqliteTable`. Variable name = model name, arg 1 = table name, arg 2 = fields. `.references()` for foreign keys.

**TypeORM:** classes with `@Entity()`. `@Column`, `@PrimaryColumn`, `@PrimaryGeneratedColumn` properties. `@OneToMany`, `@ManyToOne`, `@ManyToMany` relationships.

### Both extractors

- Defensive. Handle missing expected children.
- Never throw. Failures → Warnings.
- AST node types, not text matches.
- Long queries in `.query.ts` files.

In the PR body: every detected pattern and every known-unsupported pattern.

PR title: `feat(core): route and model extractors for TS/JS`.

---

# SESSION 8 — `Graph builder and HTML`

Opus session. Two prompts serial.

## O3 — `feat(core): graph builder stitches it all together`

- **Branch:** `feature/graph-builder`
- **Parallelizable:** no
- **Depends on:** O1, O2, S11, S12, S8
- **Model:** Opus

`packages/core/src/graph/builder.ts` exports `buildGraph(projectRoot: string): Promise<AnalysisGraph>`, replacing the earlier stub.

Flow:

1. `walkProject(projectRoot)` → file list.
2. `extractProjectMeta(projectRoot)` → name.
3. `initParsers()` once.
4. Per file, bounded concurrency via `p-limit` at `os.cpus().length`:
   - `parse(file)` — error → push Warning, continue.
   - `extractImports` — push edges + warnings.
   - TS/JS only: `extractRoutes`, `extractModels`.
   - Extract exported functions + classes via AST walks.
5. `extractDependencies(projectRoot)`.
6. Infer entry points:
   - Every `RouteNode` → `http-route`, label `${method} ${path}`.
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

Also export `analyze(projectRoot: string): Promise<AnalysisGraph>` — high-level CLI wrapper.

Export from `packages/core/src/index.ts`.

PR title: `feat(core): graph builder stitches it all together`.

---

## O4 — `feat(core): HTML renderer and template dynamification`

- **Branch:** `feature/html-renderer`
- **Parallelizable:** no
- **Depends on:** O3, S10
- **Model:** Opus

Dynamify `templates/report.html`.

### Part 1 — Placeholders

Replace hard-coded content with `{{TOKEN}}` placeholders:

- `{{PROJECT_NAME}}`, `{{ARCHMAP_VERSION}}`, `{{ANALYZED_AT}}`
- `{{STATS_JSON}}` — `{ files, modules, routes, models, dependencies }`
- `{{SYSTEM_ARCH_MERMAID}}` — Mermaid source
- `{{DATA_FLOW_JSON}}` — `Array<{ id, label, mermaidCode, summary }>`
- `{{SCHEMA_MERMAID}}` — ERD source
- `{{ROUTES_JSON}}`, `{{FILES_JSON}}`, `{{ENTITIES_JSON}}`, `{{DEPENDENCIES_JSON}}`, `{{WARNINGS_JSON}}`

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

Map `themeVariables` to report CSS custom properties. On theme toggle: recompute, `mermaid.initialize(...)`, `mermaid.run()` to re-render.

Nodes: neutral background, 1px border, generous padding, JetBrains Mono ~14px. Purple `#6c5ce7` = accent only — never default fill.

Test both modes after toggle.

### Part 3 — HTML renderer

`packages/core/src/renderers/html.ts` exports `renderHtml(graph: AnalysisGraph, templatePath: string, version: string): Promise<string>`.

1. Read template.
2. Compute placeholder values (use Mermaid renderer from S10).
3. Substitute via `replaceAll`. For JSON, `JSON.stringify(value)` with `</` → `<\/`.
4. Return HTML.

**Security:** escape all user-controlled content. `escapeHtml(s)` for text, `safeJson(x)` for script-tag JSON. CodeRabbit will flag unsafe concatenation.

Export from `packages/core/src/index.ts`.

In the PR body: every placeholder introduced and what populates it.

PR title: `feat(core): HTML renderer and template dynamification`.

---

# SESSION 9 — `CLI wiring and smoke test`

Opus session. Two prompts serial.

## O5 — `feat(cli): wire up analyze command end-to-end`

- **Branch:** `feature/cli-analyze`
- **Parallelizable:** no
- **Depends on:** O3, O4, S10, S9
- **Model:** Opus

Build the CLI entry point.

### `packages/cli/src/commands/analyze.ts`

Export `analyzeCommand(cwd: string): Promise<void>`.

1. Print `archmap v0.1.0`.
2. Print `  Scanning ./<rel path>...`.
3. Call `@archmap/core`'s `analyze(cwd)`.
4. Print `✓` milestones matching `docs/archmap-instructions.md` § CLI Output UX.
5. `renderJson`, `renderMarkdown`, `renderHtml` in parallel.
6. Write three files to `cwd`: `archmap-report.json`, `archmap.md`, `archmap-report.html`.
7. Print three paths. HTML path via `terminal-link` as clickable `file://` URL.
8. Warnings → `⚠ <N> warnings recorded in archmap-report.json` (don't spam).

Template path: ships inside `@archmap/core`. Resolve via `node_modules/@archmap/core/templates/report.html` or bundle via tsup assets. Justify choice.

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

Verify Commander API.

Stubs for `snapshot`, `diff`, `chat` that print "coming in v0.2/v0.3" and exit.

### Verification

```sh
pnpm build
pnpm link --global
cd /some/real/typescript/project
archmap
```

Three files generated; HTML opens in browser; `archmap.md` renders in VS Code markdown preview with Mermaid.

Document verification in PR body.

PR title: `feat(cli): wire up analyze command end-to-end`.

---

## O6 — `chore: pnpm-pack smoke test workflow`

- **Branch:** `chore/pack-smoke-test`
- **Parallelizable:** no
- **Depends on:** O5
- **Model:** Opus

Best defense against "works on my machine": pack the CLI as npm would and run it against a fixture.

1. **Fixture** at `tests/fixtures/sample-express-app/` — tiny Express app, couple of routes, Prisma schema, one service, a few imports.

2. **Smoke test** at `scripts/smoke-test.sh` + `scripts/smoke-test.ps1`:
   - `pnpm build`.
   - `pnpm --filter @archmap/core pack --pack-destination ./scratch/`.
   - `pnpm --filter archmap pack --pack-destination ./scratch/`.
   - Install tarballs into `./scratch/install-test/` (from tarballs, not workspace).
   - Run installed CLI against fixture.
   - Assert three output files exist.
   - Assert `archmap-report.json` parses, has non-zero `stats.fileCount`, `stats.routeCount`, `stats.modelCount`.
   - Assert `archmap.md` contains `## System architecture` and ```` ```mermaid ```` block.
   - Assert `archmap-report.html` contains `<title>` with fixture name.
   - Cleanup.

3. **Extend CI** — `smoke` job in `.github/workflows/ci.yml` depending on `build`, matrix over all three OSes, appropriate script per OS. Add to branch protection required checks.

4. PR body notes: this is the pre-publish gate for v0.2. When publishing starts, add dry-run publish check verifying tarball `files` fields.

PR title: `chore: pnpm-pack smoke test workflow`.

---

# Executing this — what to do, in order

17 Claude Code prompts + one Claude Design session. Here's the full sequence.

## Step 0 — manual setup (do now, before any Claude Code sessions)

**File setup:**

1. Add all three docs to your repo under `docs/`:
   - `docs/archmap-instructions.md`
   - `docs/claude-code-preamble.md`
   - `docs/prompts-for-v1.md`
2. Commit + push directly to `main` (branch protection isn't enforced yet).

**Tooling + identity:**

3. Set git identity globally:
   ```sh
   git config --global user.name "Misbah Ahmed Nauman"
   git config --global user.email "<your-github-email>"
   ```
4. Verify `gh` CLI: `gh auth status` — should show you logged in. Install via `brew install gh && gh auth login` if missing.
5. Verify current Node LTS at nodejs.org. Needed for H2 and S1.

**GitHub UI setup (before H0 can run):**

6. Go to **https://github.com/users/MisbahAN/projects**. Click **New project**.
7. Template: **Board**. Name: `archmap v0.1`. Description: `v0.1 shipping checklist. Issues move through columns automatically based on PR state.` Click Create.
8. Link the project to your `archmap` repo: ⋯ menu → Settings → Manage access → add `MisbahAN/archmap`.
9. Columns: keep the default **Todo**, **In Progress**, **Done**. (Don't add `In Review` — the automation doesn't support it cleanly; three columns is enough.)
10. Go to ⋯ menu → Workflows:
    - **Auto-add to project** → turn ON. Filter: `is:issue milestone:v0.1.0`.
    - **Item closed** → set status to **Done**. Turn ON.
    - **Pull request merged** → set status to **Done**. Turn ON.
    - **Auto-archive items** → turn OFF for now.
11. Create the milestone: go to **https://github.com/MisbahAN/archmap/milestones** → New milestone. Title: `v0.1.0`. Description: `First shippable release. CLI generates HTML report, archmap.md, and JSON. Full extraction for TypeScript/JavaScript; basic extraction for Python/Go/C#/C++/Java. Landing page live at archmap.dev.` No due date. Create.

**Other prep:**

12. Create a Vercel account if you don't have one (needed in Session 5).
13. Consider buying `archmap.dev` at Cloudflare Registrar (cheapest `.dev` at ~$9/yr). You can also wait until Session 5.
14. CodeRabbit: free tier requires a public repo. If keeping private for now, skip installation — the config file from S5 will sit dormant until you flip the repo public.
15. Claude Code Desktop: confirm you can select Haiku/Sonnet/Opus.
16. Claude Design access: confirm you can start a Design session.

**Pick your working directories:**

17. Primary checkout at e.g. `~/code/archmap`. Create `~/code/archmap-wt/` for worktrees.

## Step 1 — Session 0 (Haiku, ~10 min)

Bootstrap issues.

1. Open Claude Code, select **Haiku**.
2. Paste `docs/claude-code-preamble.md`.
3. Paste this ticket line: `Ticket: N/A — one-time bootstrap, no issue tracking itself\nException: this task runs on main and creates no commits. Skip the branch check.`
4. Paste H0.
5. Claude Code uses `gh` to create labels, 22 issues, verifies the milestone and project board exist, adds all issues to the board. Prints a summary URL.
6. Open the board URL. Verify all 22 issues are in Todo.

No PR. No commits.

## Step 2 — Session 1 (Haiku, ~20 min)

Three Haiku sessions in three worktrees. Copy the ticket number for each from the board before pasting:

```sh
git worktree add ../archmap-wt/add-license -b chore/add-license
git worktree add ../archmap-wt/add-nvmrc -b chore/add-nvmrc
git worktree add ../archmap-wt/cleanup-scaffold -b chore/cleanup-scaffold
```

Three terminals. In each: `cd` + `claude` + paste preamble + paste `Ticket: #<N> — <title>` + paste H1/H2/H3.

Three PRs appear (Claude Code opens them). You squash-merge each after you're satisfied. Cleanup:

```sh
cd ~/code/archmap
git worktree remove ../archmap-wt/add-license
git worktree remove ../archmap-wt/add-nvmrc
git worktree remove ../archmap-wt/cleanup-scaffold
git pull
```

## Step 3 — Session 2 (Sonnet, 1–2 hours)

Serial S1 → S2, then parallel S3/S4/S5/S6.

1. `git checkout -b chore/monorepo-wiring` → Sonnet → paste preamble + ticket + S1 → merge.
2. After merge: set basic branch protection in GitHub Settings → Branches → "Require PR". Full status checks come after S4 lands.
3. `git checkout -b chore/lint-and-hooks` → Sonnet → S2 → merge.
4. Fork four worktrees for S3, S4, S5, S6. Four parallel Sonnet sessions, each with its own ticket.
5. Merge all four.
6. After S4 merges: Settings → Branches → edit `main` rule → add required status checks (`lint`, `build (ubuntu-latest)`, `build (macos-latest)`, `build (windows-latest)`, CodeRabbit if public).

## Step 4 — Session 3 (Sonnet, 20 min)

`git checkout -b feature/graph-types` → Sonnet → S7 → merge.

## Step 5 — Session 4 (Sonnet, 1–2 hours)

Four worktrees in parallel: S8, S9, S10, S12. Four parallel Sonnet sessions.

## Step 6 — Session 5 (Sonnet + Claude Design, ~2–4 hours)

1. `git checkout -b chore/website-scaffold` → Sonnet → S13 → merge.
2. Buy `archmap.dev` if not already (Cloudflare recommended).
3. Manual Vercel setup (exact steps in S13's PR body).
4. Confirm placeholder page live at `archmap.dev`.
5. **Switch to Claude Design** — install SVG animations skill, paste `docs/landing-page-prompt.md`, attach `docs/archmap-instructions.md`, iterate 3–5 rounds.
6. When final: create `feature/landing-page` branch manually, drop Claude Design output into `website/`, commit `feat(website): build archmap.dev landing page`, push, open PR manually.
7. Verify Vercel preview at 4 breakpoints.
8. Merge. Vercel promotes to production.

## Step 7 — Session 6 (Opus + Sonnet)

1. `git checkout -b feature/parser-infra` → Opus → O1 → merge.
2. `git checkout -b feature/ts-import-extractor` → Sonnet → S11 → merge.

## Step 8 — Session 7 (Opus, ~2 hours)

`git checkout -b feature/route-model-extractors` → Opus → O2 → merge.

Longest single task in v0.1. Review the PR carefully.

## Step 9 — Session 8 (Opus, serial)

1. `git checkout -b feature/graph-builder` → Opus → O3 → merge.
2. `git checkout -b feature/html-renderer` → Opus → O4 → merge.

## Step 10 — Session 9 (Opus, serial)

1. `git checkout -b feature/cli-analyze` → Opus → O5 → merge.
2. `git checkout -b chore/pack-smoke-test` → Opus → O6 → merge.

## Step 11 — dogfooding

After O6: v0.1 feature-complete. Before calling it done:

1. Run `archmap` on 5–10 real TypeScript repos (mix of stacks).
2. Review HTML, `archmap.md`, warnings in JSON.
3. Triage issues: bug (new GitHub issue, label `v0.1-polish`) / known limitation (document in README) / acceptable.
4. Cut a v0.1-polish milestone. Fix. Re-dogfood.

Only after dogfooding is v0.1 "done." Then start v0.2 (Vitest, AI provider abstraction, `--ai`, npm publishing).

---

# Notes on Claude Code Desktop

- Caveman plugin instruction in the preamble is the backup if auto-activation fails.
- Model tier is chosen at session start — no auto-routing.
- If a session drops context, the conventional-commits summary + ticket line is enough to restart fresh.
- Never generate `.md` or doc files unless the prompt explicitly asks (S6 for README, H1 for LICENSE, S13 for landing-page-prompt — that's the full list for v0.1).
