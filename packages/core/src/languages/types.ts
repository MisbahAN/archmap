import type { Tree } from 'web-tree-sitter'
import type { RawImport } from '../extractors/imports.js'
import type { ClassNode, FunctionNode, ModelNode, RouteNode, Warning } from '../graph/types.js'

export interface FileAnalysis {
  imports: RawImport[]
  functions: FunctionNode[]
  classes: ClassNode[]
  routes: RouteNode[]
  models: ModelNode[]
  warnings: Warning[]
  /** Packages or namespaces the file declares (Java, C#). */
  namespaces: string[]
  /** Classes that might be models, kept only when another file names them as one (EF Core `DbSet<T>`). */
  modelCandidates: ModelNode[]
  /** Names this file declares as models, for candidates that live in other files. */
  modelNames: string[]
  /** Parent classes that only pass fields on to models (JPA `@MappedSuperclass`, SQLModel bases). */
  superclasses: ModelNode[]
}

/** Returns the ids of the project files an import points to, or none for outside code. */
export type ImportResolver = (from: string, raw: RawImport) => string[]

export interface LanguageSupport {
  analyze(fileId: string, tree: Tree): FileAnalysis
  createResolver(files: Array<{ id: string; namespaces: string[] }>): ImportResolver
}

export const emptyAnalysis = (): FileAnalysis => ({
  imports: [],
  functions: [],
  classes: [],
  routes: [],
  models: [],
  warnings: [],
  namespaces: [],
  modelCandidates: [],
  modelNames: [],
  superclasses: [],
})
