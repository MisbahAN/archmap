# archmap

`archmap` has 47 source files (5305 lines) in 18 modules, written in javascript, typescript. It has 0 routes, 0 models and 8 dependencies.

## Stats

- Files: 47 (5305 lines)
- Modules: 18
- Routes: 0
- Models: 0
- Dependencies: 8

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
  m8["packages/core/src/extractors<br/>7 files"]
  m9["packages/core/src/graph<br/>5 files"]
  m10["packages/core/src/languages<br/>9 files"]
  m11["packages/core/src/parsers<br/>1 file"]
  m12["packages/core/src/renderers<br/>5 files"]
  m13["packages/core/templates<br/>1 file"]
  m14["packages/vscode<br/>1 file"]
  m15["packages/vscode/scripts<br/>1 file"]
  m16["packages/vscode/src<br/>1 file"]
  m17["tests<br/>3 files"]
  m10 -->|3| m8
  m10 -->|7| m9
  m11 --> m9
  m12 -->|2| m6
  m12 -->|4| m9
  m16 --> m5
  m2 --> m5
  m5 --> m11
  m5 -->|2| m12
  m5 --> m6
  m5 --> m8
  m5 -->|3| m9
  m6 -->|3| m7
  m8 -->|6| m9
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
- `packages/vscode/src/extension.ts` (71 lines)

### config

- `packages/cli/tsup.config.ts` (10 lines)
- `packages/core/tsup.config.ts` (9 lines)
- `packages/vscode/tsup.config.ts` (12 lines)

## Dependencies

### Production

None.

### Development

- @biomejs/biome ^2.4.13
- @changesets/cli ^2.31.0
- @types/node ^22.20.8
- husky ^9.1.7
- lint-staged ^16.4.0
- tsup ^8.5.1
- turbo ^2.9.6
- typescript ^5.9.3

*generated by archmap v0.2.0 at 2026-12-25T11:00:21.715Z*
