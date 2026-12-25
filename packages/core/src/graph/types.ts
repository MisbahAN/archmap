// All references are string IDs so the graph serializes as plain JSON.
// A file's id is its path relative to the project root, with forward slashes.

export type Language =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'go'
  | 'java'
  | 'csharp'
  | 'cpp'
  | 'rust'
  | 'ruby'

export type FileRole = 'entry' | 'route' | 'service' | 'model' | 'config' | 'util' | 'other'

export interface FileNode {
  id: string
  path: string
  language: Language
  lines: number
  moduleId: string
  role?: FileRole
}

/** A module is a directory; the system architecture layer draws one node per module. */
export interface ModuleNode {
  id: string
  path: string
  fileCount: number
  lines: number
}

export interface ImportEdge {
  from: string
  to: string
  kind: 'static' | 'dynamic' | 'require' | 'type' | 'side-effect'
}

export interface FunctionNode {
  id: string
  fileId: string
  name: string
  exported: boolean
  kind: 'function' | 'method' | 'arrow'
}

export interface ClassNode {
  id: string
  fileId: string
  name: string
  exported: boolean
  methods: string[]
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD' | 'ALL'

export type RouteFramework =
  | 'express'
  | 'fastify'
  | 'koa'
  | 'next-app'
  | 'next-pages'
  | 'fastapi'
  | 'flask'
  | 'net-http'
  | 'gin'
  | 'spring'
  | 'aspnet'
  | 'unknown'

export interface RouteNode {
  id: string
  fileId: string
  method: HttpMethod
  path: string
  /** Name as written at the route, or `inline` for an anonymous function. */
  handler?: string
  handlerId?: string
  framework: RouteFramework
  auth?: string
  validation?: string
}

export type Orm =
  | 'prisma'
  | 'drizzle'
  | 'typeorm'
  | 'sqlalchemy'
  | 'sqlmodel'
  | 'gorm'
  | 'jpa'
  | 'efcore'
  | 'unknown'

export interface ModelField {
  name: string
  type: string
  optional: boolean
  primaryKey?: boolean
  unique?: boolean
  /** Id of the model this field points to. */
  references?: string
}

export interface ModelNode {
  id: string
  fileId: string
  name: string
  orm: Orm
  /** Database table name, when the source states it. */
  table?: string
  /** Parent class whose fields this model inherits. Used while building, never in the output. */
  extends?: string
  fields: ModelField[]
}

export interface EntryPoint {
  id: string
  fileId: string
  label: string
  kind: 'http-route' | 'cli-main' | 'lib-main' | 'queue-consumer' | 'other'
}

export interface DependencySpec {
  name: string
  version: string
  dev: boolean
}

export interface Warning {
  file?: string
  kind: 'parse-error' | 'unsupported-language' | 'extractor-failure' | 'skipped-file' | 'other'
  message: string
}

export type SystemKind =
  | 'client'
  | 'web'
  | 'service'
  | 'worker'
  | 'database'
  | 'cache'
  | 'queue'
  | 'storage'
  | 'external'

/** The file and line that prove a part or an arrow. `note` is our own words, never the source text. */
export interface SystemEvidence {
  file: string
  line: number
  note: string
}

export interface SystemPart {
  id: string
  name: string
  kind: SystemKind
  tech?: string
  evidence: SystemEvidence[]
  addedByYou?: boolean
  /** Only there for development (a compose profile, a seed or load-test job); hidden until "Show dev tools". */
  dev?: boolean
}

export interface SystemLink {
  from: string
  to: string
  /** How the two talk: HTTP, WebSocket, SQL, publish, consume, writes, reads, starts after. */
  label: string
  /** `found` is backed by code or config that connects the two; `likely` comes with a reason. */
  certainty: 'found' | 'likely'
  reason?: string
  evidence: SystemEvidence[]
  addedByYou?: boolean
  dev?: boolean
}

export interface SystemDesign {
  parts: SystemPart[]
  links: SystemLink[]
}

export interface AnalysisGraph {
  version: '0.1.0'
  project: { name: string; root: string; analyzedAt: string }
  stats: {
    fileCount: number
    lineCount: number
    moduleCount: number
    routeCount: number
    modelCount: number
    dependencyCount: number
  }
  files: FileNode[]
  modules: ModuleNode[]
  functions: FunctionNode[]
  classes: ClassNode[]
  imports: ImportEdge[]
  routes: RouteNode[]
  models: ModelNode[]
  entryPoints: EntryPoint[]
  dependencies: DependencySpec[]
  /** Package files archmap found but cannot read yet, so zero dependencies there means unknown. */
  unreadManifests: string[]
  warnings: Warning[]
  system: SystemDesign
}
