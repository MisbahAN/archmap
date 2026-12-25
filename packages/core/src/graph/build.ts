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
  extractSystem,
  extractTypeormModels,
  linkReferences,
} from '../extractors/index.js'
import { createResolver } from '../extractors/resolve.js'
import { type FileAnalysis, type LanguageSupport, languageToSupport } from '../languages/index.js'
import { parseSource } from '../parsers/index.js'
import { walkProject } from '../walker.js'
import { createEmptyGraph } from './builder.js'
import { inheritFields } from './inherit.js'
import type {
  AnalysisGraph,
  ClassNode,
  EntryPoint,
  FileNode,
  FileRole,
  FunctionNode,
  ImportEdge,
  Language,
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
  const fileToAnalysis = new Map<string, FileAnalysis>()

  for (const file of walked.files) {
    let text: string
    try {
      text = await readFile(path.join(absoluteRoot, file.path), 'utf8')
    } catch (error) {
      warnings.push({ file: file.path, kind: 'skipped-file', message: messageOf(error) })
      continue
    }
    fileToLines.set(file.path, countLines(text))
    if (file.language !== 'typescript' && file.language !== 'javascript') {
      const support = languageToSupport[file.language]
      if (!support) continue
      try {
        const analysis = await analyzeOther(support, file, text)
        fileToAnalysis.set(file.path, analysis)
        functions.push(...analysis.functions)
        classes.push(...analysis.classes)
        routes.push(...analysis.routes)
        models.push(...analysis.models)
        warnings.push(...analysis.warnings)
      } catch (error) {
        warnings.push({ file: file.path, kind: 'extractor-failure', message: messageOf(error) })
      }
      continue
    }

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
    ignoreFiles: ['.archmapignore'],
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
  const superclasses = [...fileToAnalysis.values()].flatMap((analysis) => analysis.superclasses)
  models = linkReferences(
    inheritFields([...models, ...hintedCandidates(fileToAnalysis, models)], superclasses),
  )

  const fileIds = new Set(walked.files.map((file) => file.path))
  const resolver = await createResolver(absoluteRoot, fileIds)
  const entryPoints = findEntryPoints(routes, resolver.packageEntries(), fileIds)
  const {
    dependencies,
    unreadManifests,
    warnings: dependencyWarnings,
  } = await extractDependencies(absoluteRoot)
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
  graph.imports = mergeEdges(
    await resolver.resolveImports(fileToImports),
    resolveOtherImports(walked.files, fileToAnalysis),
  )
  graph.routes = dedupeById(routes).sort(byId)
  graph.models = models.sort(byId)
  graph.entryPoints = entryPoints.sort(byId)
  graph.dependencies = dependencies
  graph.unreadManifests = unreadManifests
  const { system, warnings: systemWarnings } = await extractSystem(absoluteRoot, graph)
  graph.system = system
  warnings.push(...systemWarnings)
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

async function analyzeOther(
  support: LanguageSupport,
  file: { path: string; language: Language },
  text: string,
): Promise<FileAnalysis> {
  const tree = await parseSource(file.language, file.path, text)
  const analysis = support.analyze(file.path, tree)
  if (tree.rootNode.hasError) {
    analysis.warnings.push({
      file: file.path,
      kind: 'parse-error',
      message: 'syntax errors; extracted what was readable',
    })
  }
  return analysis
}

/**
 * A class becomes a model only when some file in the project registers it as one. When two
 * classes share a name, the one closest to the registering file wins.
 */
function hintedCandidates(
  fileToAnalysis: Map<string, FileAnalysis>,
  existing: ModelNode[],
): ModelNode[] {
  const known = new Set(existing.map((model) => model.id))
  const candidates = [...fileToAnalysis.values()].flatMap((analysis) => analysis.modelCandidates)
  const picked = new Map<string, ModelNode>()
  for (const [registrar, analysis] of fileToAnalysis) {
    for (const name of analysis.modelNames) {
      const closest = candidates
        .filter((model) => model.name === name && !known.has(model.id))
        .sort((a, b) => sharedDirs(registrar, b.fileId) - sharedDirs(registrar, a.fileId))[0]
      if (closest) picked.set(closest.id, closest)
    }
  }
  return [...picked.values()]
}

function sharedDirs(a: string, b: string): number {
  const left = a.split('/')
  const right = b.split('/')
  let count = 0
  while (count < left.length - 1 && left[count] === right[count]) count++
  return count
}

function resolveOtherImports(
  walkedFiles: Array<{ path: string; language: Language }>,
  fileToAnalysis: Map<string, FileAnalysis>,
): ImportEdge[] {
  const edges: ImportEdge[] = []
  for (const [language, support] of Object.entries(languageToSupport)) {
    const ofLanguage = walkedFiles.filter((file) => file.language === language)
    const resolve = support.createResolver(
      ofLanguage.map((file) => ({
        id: file.path,
        namespaces: fileToAnalysis.get(file.path)?.namespaces ?? [],
      })),
    )
    for (const file of ofLanguage) {
      for (const raw of fileToAnalysis.get(file.path)?.imports ?? []) {
        for (const to of resolve(file.path, raw)) {
          if (to !== file.path) edges.push({ from: file.path, to, kind: raw.kind })
        }
      }
    }
  }
  return edges
}

function mergeEdges(...lists: ImportEdge[][]): ImportEdge[] {
  const keyToEdge = new Map(
    lists.flat().map((edge) => [`${edge.from}\0${edge.to}\0${edge.kind}`, edge]),
  )
  return [...keyToEdge.values()].sort(
    (a, b) =>
      a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind),
  )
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
    if (
      /(^|\/)(cli|main)\.([cm]?[jt]s|py|go|rs|rb|cpp|cc)$|(^|\/)(__main__\.py|Program\.cs)$/.test(
        fileId,
      ) ||
      /(^|\/)bin\//.test(fileId)
    ) {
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
