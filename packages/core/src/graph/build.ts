import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import type { RawImport } from '../extractors/imports.js'
import {
  extractDeclarations,
  extractDependencies,
  extractDrizzleModels,
  extractPrismaModels,
  extractProjectName,
  extractRawImports,
  extractRoutes,
  extractTypeormModels,
  linkReferences,
} from '../extractors/index.js'
import { createResolver } from '../extractors/resolve.js'
import { parseSource } from '../parsers/index.js'
import { walkProject } from '../walker.js'
import { createEmptyGraph } from './builder.js'
import type {
  AnalysisGraph,
  ClassNode,
  EntryPoint,
  FileNode,
  FileRole,
  FunctionNode,
  ModelNode,
  RouteNode,
  Warning,
} from './types.js'

const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Scans `root` and returns the whole graph. One bad file becomes a warning, never a failure. */
export async function buildGraph(root: string): Promise<AnalysisGraph> {
  const absoluteRoot = path.resolve(root)
  const graph = createEmptyGraph({
    name: await extractProjectName(absoluteRoot),
    root: absoluteRoot,
  })
  const walked = await walkProject(absoluteRoot)
  const warnings: Warning[] = [...walked.warnings]
  const functions: FunctionNode[] = []
  const classes: ClassNode[] = []
  const routes: RouteNode[] = []
  let models: ModelNode[] = []
  const fileToImports = new Map<string, RawImport[]>()
  const fileToLines = new Map<string, number>()

  for (const file of walked.files) {
    let text: string
    try {
      text = await readFile(path.join(absoluteRoot, file.path), 'utf8')
    } catch (error) {
      warnings.push({ file: file.path, kind: 'skipped-file', message: messageOf(error) })
      continue
    }
    fileToLines.set(file.path, countLines(text))
    if (file.language !== 'typescript' && file.language !== 'javascript') continue

    try {
      const tree = await parseSource(file.language, file.path, text)
      if (tree.rootNode.hasError) {
        warnings.push({
          file: file.path,
          kind: 'parse-error',
          message: 'syntax errors; extracted what was readable',
        })
      }
      const imports = extractRawImports(tree)
      fileToImports.set(file.path, imports)
      const declarations = extractDeclarations(file.path, tree)
      functions.push(...declarations.functions)
      classes.push(...declarations.classes)
      const found = extractRoutes({
        fileId: file.path,
        tree,
        specifiers: imports.map((i) => i.specifier),
      })
      routes.push(...found.routes)
      warnings.push(...found.warnings)
      models.push(
        ...extractDrizzleModels(file.path, tree),
        ...extractTypeormModels(file.path, tree),
      )
    } catch (error) {
      warnings.push({ file: file.path, kind: 'extractor-failure', message: messageOf(error) })
    }
  }

  for (const prismaFile of await globby('**/*.prisma', {
    cwd: absoluteRoot,
    gitignore: true,
    ignore: ['**/node_modules/**'],
  })) {
    try {
      models.push(
        ...extractPrismaModels(
          prismaFile,
          await readFile(path.join(absoluteRoot, prismaFile), 'utf8'),
        ),
      )
    } catch (error) {
      warnings.push({ file: prismaFile, kind: 'extractor-failure', message: messageOf(error) })
    }
  }
  models = linkReferences(models)

  const fileIds = new Set(walked.files.map((file) => file.path))
  const resolver = await createResolver(absoluteRoot, fileIds)
  const entryPoints = findEntryPoints(routes, resolver.packageEntries(), fileIds)
  const { dependencies, warnings: dependencyWarnings } = await extractDependencies(absoluteRoot)
  warnings.push(...dependencyWarnings)

  const roles = assignRoles(
    walked.files.map((file) => file.path),
    routes,
    models,
    entryPoints,
  )
  const files: FileNode[] = walked.files.map((file) => ({
    id: file.path,
    path: file.path,
    language: file.language,
    lines: fileToLines.get(file.path) ?? 0,
    moduleId: path.posix.dirname(file.path),
    role: roles.get(file.path) ?? 'other',
  }))

  graph.files = files.sort(byId)
  graph.modules = buildModules(files)
  graph.functions = dedupeById(functions).sort(byId)
  graph.classes = dedupeById(classes).sort(byId)
  graph.imports = await resolver.resolveImports(fileToImports)
  graph.routes = dedupeById(routes).sort(byId)
  graph.models = models.sort(byId)
  graph.entryPoints = entryPoints.sort(byId)
  graph.dependencies = dependencies
  graph.warnings = warnings.sort((a, b) =>
    `${a.file}${a.message}`.localeCompare(`${b.file}${b.message}`),
  )
  graph.stats = {
    fileCount: files.length,
    lineCount: files.reduce((sum, file) => sum + file.lines, 0),
    moduleCount: graph.modules.length,
    routeCount: graph.routes.length,
    modelCount: graph.models.length,
    dependencyCount: dependencies.length,
  }
  return graph
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function countLines(text: string): number {
  if (text === '') return 0
  return text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

function buildModules(files: FileNode[]): AnalysisGraph['modules'] {
  const moduleToTotals = new Map<string, { fileCount: number; lines: number }>()
  for (const file of files) {
    const totals = moduleToTotals.get(file.moduleId) ?? { fileCount: 0, lines: 0 }
    moduleToTotals.set(file.moduleId, {
      fileCount: totals.fileCount + 1,
      lines: totals.lines + file.lines,
    })
  }
  return [...moduleToTotals].map(([id, totals]) => ({ id, path: id, ...totals })).sort(byId)
}

function findEntryPoints(
  routes: RouteNode[],
  packageEntries: Array<{ fileId: string; kind: 'lib-main' | 'cli-main'; label: string }>,
  fileIds: Set<string>,
): EntryPoint[] {
  const entries: EntryPoint[] = routes.map((route) => ({
    id: `http-route:${route.id}`,
    fileId: route.fileId,
    label: `${route.method} ${route.path}`,
    kind: 'http-route',
  }))
  for (const entry of packageEntries) {
    entries.push({
      id: `${entry.kind}:${entry.fileId}`,
      fileId: entry.fileId,
      label: entry.label,
      kind: entry.kind,
    })
  }
  for (const fileId of fileIds) {
    if (/(^|\/)(cli|main)\.[cm]?[jt]s$/.test(fileId) || /(^|\/)bin\//.test(fileId)) {
      entries.push({ id: `cli-main:${fileId}`, fileId, label: fileId, kind: 'cli-main' })
    }
  }
  return dedupeById(entries)
}

function assignRoles(
  fileIds: string[],
  routes: RouteNode[],
  models: ModelNode[],
  entryPoints: EntryPoint[],
): Map<string, FileRole> {
  const fileToRole = new Map<string, FileRole>()
  for (const fileId of fileIds) {
    if (/(^|\/)(tsconfig|jsconfig)[^/]*\.json$|\.config\.[cm]?[jt]s$/.test(fileId))
      fileToRole.set(fileId, 'config')
    else if (/(^|\/)(services?)\//.test(fileId)) fileToRole.set(fileId, 'service')
    else if (/(^|\/)(utils?|lib|helpers?)\//.test(fileId)) fileToRole.set(fileId, 'util')
  }
  for (const entry of entryPoints)
    if (entry.kind !== 'http-route') fileToRole.set(entry.fileId, 'entry')
  for (const model of models) fileToRole.set(model.fileId, 'model')
  for (const route of routes) fileToRole.set(route.fileId, 'route')
  return fileToRole
}
