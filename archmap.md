# archmap

`archmap` has 54 source files (8706 lines) in 18 modules, written in javascript, typescript. It has 0 routes and 0 models. Dependencies: 43.

## Stats

- Files: 54 (8706 lines)
- Modules: 18
- Routes: 0
- Models: 0
- Dependencies: 43

## System design

```mermaid
flowchart LR
  p0["Anthropic<br/>Claude API"]
  p1["OpenAI<br/>OpenAI API"]
  p2["archmap<br/>Node.js"]
  p2 -->|HTTP| p0
  p2 -->|HTTP| p1
```

### Parts

- **Anthropic**: external, Claude API. Proof: `packages/core/src/ai/providers/index.ts:70`.
- **OpenAI**: external, OpenAI API. Proof: `packages/core/src/ai/providers/index.ts:80`.
- **archmap**: worker, Node.js. Proof: `packages/core/src/ai/providers/index.ts:70`.

### Arrows

- archmap to Anthropic: HTTP, found in code or config. Proof: `packages/core/src/ai/providers/index.ts:70`.
- archmap to OpenAI: HTTP, found in code or config. Proof: `packages/core/src/ai/providers/index.ts:80`.

## System architecture

```mermaid
flowchart TB
  m0["packages/cli<br/>1 file"]
  m1["packages/cli/scripts<br/>1 file"]
  m2["packages/cli/src<br/>1 file"]
  m3["packages/core<br/>1 file"]
  m4["packages/core/scripts<br/>1 file"]
  m5["packages/core/src<br/>3 files"]
  m6["packages/core/src/ai<br/>4 files"]
  m7["packages/core/src/ai/providers<br/>1 file"]
  m8["packages/core/src/extractors<br/>9 files"]
  m9["packages/core/src/graph<br/>5 files"]
  m10["packages/core/src/languages<br/>9 files"]
  m11["packages/core/src/parsers<br/>1 file"]
  m12["packages/core/src/renderers<br/>9 files"]
  m13["packages/core/templates<br/>1 file"]
  m14["packages/vscode<br/>1 file"]
  m15["packages/vscode/scripts<br/>1 file"]
  m16["packages/vscode/src<br/>1 file"]
  m17["tests<br/>4 files"]
  m10 -->|3| m8
  m10 -->|7| m9
  m11 --> m9
  m12 -->|2| m6
  m12 -->|8| m9
  m16 --> m5
  m2 --> m5
  m5 --> m11
  m5 -->|2| m12
  m5 --> m6
  m5 --> m8
  m5 -->|3| m9
  m6 --> m12
  m6 -->|3| m7
  m8 --> m11
  m8 -->|2| m5
  m8 -->|7| m9
  m9 --> m10
  m9 --> m11
  m9 --> m5
  m9 -->|3| m8
```

## Data flow

### @misbahan/archmap

```mermaid
sequenceDiagram
  participant caller as User
  participant p0 as packages/cli/src/index.ts
  participant p1 as packages/core/src/index.ts
  participant p2 as packages/core/src/ai/index.ts
  participant p3 as packages/core/src/diff.ts
  participant p4 as packages/core/src/extractors/index.ts
  participant p5 as packages/core/src/graph/index.ts
  participant p6 as packages/core/src/parsers/index.ts
  participant p7 as packages/core/src/ai/keys.ts
  participant p8 as packages/core/src/ai/prompts.ts
  participant p9 as packages/core/src/ai/providers/index.ts
  caller->>p0: run @misbahan/archmap
  p0->>p1: imports
  p1->>p2: imports
  p1->>p3: imports
  p1->>p4: imports
  p1->>p5: imports
  p1->>p6: imports
  p2->>p7: imports
  p2->>p8: imports
  p2->>p9: imports
```

_Limited to 3 levels, 10 files and 5 imports per file._

### @misbahan/archmap

```mermaid
sequenceDiagram
  participant caller as Consumer
  participant p0 as packages/cli/src/index.ts
  participant p1 as packages/core/src/index.ts
  participant p2 as packages/core/src/ai/index.ts
  participant p3 as packages/core/src/diff.ts
  participant p4 as packages/core/src/extractors/index.ts
  participant p5 as packages/core/src/graph/index.ts
  participant p6 as packages/core/src/parsers/index.ts
  participant p7 as packages/core/src/ai/keys.ts
  participant p8 as packages/core/src/ai/prompts.ts
  participant p9 as packages/core/src/ai/providers/index.ts
  caller->>p0: import @misbahan/archmap
  p0->>p1: imports
  p1->>p2: imports
  p1->>p3: imports
  p1->>p4: imports
  p1->>p5: imports
  p1->>p6: imports
  p2->>p7: imports
  p2->>p8: imports
  p2->>p9: imports
```

_Limited to 3 levels, 10 files and 5 imports per file._

### @archmap/core

```mermaid
sequenceDiagram
  participant caller as Consumer
  participant p0 as packages/core/src/index.ts
  participant p1 as packages/core/src/ai/index.ts
  participant p2 as packages/core/src/diff.ts
  participant p3 as packages/core/src/extractors/index.ts
  participant p4 as packages/core/src/graph/index.ts
  participant p5 as packages/core/src/parsers/index.ts
  participant p6 as packages/core/src/ai/keys.ts
  participant p7 as packages/core/src/ai/prompts.ts
  participant p8 as packages/core/src/ai/providers/index.ts
  participant p9 as packages/core/src/renderers/mermaid.ts
  caller->>p0: import @archmap/core
  p0->>p1: imports
  p0->>p2: imports
  p0->>p3: imports
  p0->>p4: imports
  p0->>p5: imports
  p1->>p6: imports
  p1->>p7: imports
  p1->>p8: imports
  p2->>p9: imports
```

_Limited to 3 levels, 10 files and 5 imports per file._

### archmap-vscode

```mermaid
sequenceDiagram
  participant caller as Consumer
  participant p0 as packages/vscode/src/extension.ts
  participant p1 as packages/core/src/index.ts
  participant p2 as packages/core/src/ai/index.ts
  participant p3 as packages/core/src/diff.ts
  participant p4 as packages/core/src/extractors/index.ts
  participant p5 as packages/core/src/graph/index.ts
  participant p6 as packages/core/src/parsers/index.ts
  participant p7 as packages/core/src/ai/keys.ts
  participant p8 as packages/core/src/ai/prompts.ts
  participant p9 as packages/core/src/ai/providers/index.ts
  caller->>p0: import archmap-vscode
  p0->>p1: imports
  p1->>p2: imports
  p1->>p3: imports
  p1->>p4: imports
  p1->>p5: imports
  p1->>p6: imports
  p2->>p7: imports
  p2->>p8: imports
  p2->>p9: imports
```

_Limited to 3 levels, 10 files and 5 imports per file._

## Schema

No database models detected.

## API surface

No API routes detected.

## Key files

### entry

- `packages/core/src/index.ts` (7 lines, imported by 2)
- `packages/cli/src/index.ts` (258 lines)
- `packages/vscode/src/extension.ts` (144 lines)

### config

- `packages/cli/tsup.config.ts` (10 lines)
- `packages/core/tsup.config.ts` (13 lines)
- `packages/vscode/tsup.config.ts` (12 lines)

## Dependencies

### Production

- Ardalis.Specification 9.0.0
- Flask 
- Microsoft.EntityFrameworkCore 9.0.0
- Npgsql 4.1.9
- Redis 
- Serilog 4.0.0
- StackExchange.Redis 2.2.4
- clsx ^2.1.0
- express ^4.0.0
- fastapi ==0.110
- fastify ^4
- github.com/go-chi/chi/v5 v5.0.12
- globby ^17.0.0
- next ^14
- pg ^8.0.0
- react ^19.0.0
- uvicorn >=0.29
- web-tree-sitter 0.27.3
- zod ^3

### Development

- @archmap/core workspace:*
- @biomejs/biome ^2.4.13
- @changesets/cli ^2.31.0
- @types/node ^22.20.8
- @types/vscode ^1.95.0
- @vscode/vsce ^3.6.0
- elkjs ^0.12.2
- husky ^9.1.7
- lint-staged ^16.4.0
- tree-sitter-c-sharp 0.25.0
- tree-sitter-cpp 0.23.4
- tree-sitter-go 0.25.0
- tree-sitter-java 0.23.5
- tree-sitter-javascript 0.25.0
- tree-sitter-python 0.25.0
- tree-sitter-ruby 0.23.1
- tree-sitter-rust 0.24.0
- tree-sitter-typescript 0.23.2
- tsup ^8.5.1
- turbo ^2.9.6
- typescript ^5.9.3
- vite ^8.0.0
- vitest ^5.1.2
- yaml ^2.9.1

*generated by archmap v0.4.3 at 2026-12-26T07:49:43.710Z*
