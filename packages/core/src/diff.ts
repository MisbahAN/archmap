import type { AnalysisGraph } from './graph/types.js'
import { renderSystemArchitecture } from './renderers/mermaid.js'

export interface Change<T = string> {
  added: T[]
  removed: T[]
}

export interface GraphDiff {
  files: Change
  modules: Change
  /** Edges between modules, written `from -> to`. */
  moduleEdges: Change
  /** Routes as `METHOD path`. */
  routes: Change
  models: Change & { changed: Array<{ name: string; added: string[]; removed: string[] }> }
  dependencies: Change & { changed: Array<{ name: string; before: string; after: string }> }
  stats: Record<string, [before: number, after: number]>
}

const MAX_LISTED = 50

function change(before: Iterable<string>, after: Iterable<string>): Change {
  const left = new Set(before)
  const right = new Set(after)
  return {
    added: [...right].filter((item) => !left.has(item)).sort(),
    removed: [...left].filter((item) => !right.has(item)).sort(),
  }
}

function moduleEdges(graph: AnalysisGraph): string[] {
  const fileToModule = new Map(graph.files.map((file) => [file.id, file.moduleId]))
  const edges = new Set<string>()
  for (const edge of graph.imports) {
    const from = fileToModule.get(edge.from)
    const to = fileToModule.get(edge.to)
    if (from && to && from !== to) edges.add(`${from} -> ${to}`)
  }
  return [...edges]
}

export function diffGraphs(before: AnalysisGraph, after: AnalysisGraph): GraphDiff {
  const route = (r: { method: string; path: string }) => `${r.method} ${r.path}`
  const modelFields = (graph: AnalysisGraph) =>
    new Map(graph.models.map((model) => [model.name, new Set(model.fields.map((f) => f.name))]))
  const beforeModels = modelFields(before)
  const afterModels = modelFields(after)
  const models = change(beforeModels.keys(), afterModels.keys())
  const changedModels = [...afterModels]
    .filter(([name]) => beforeModels.has(name))
    .map(([name, fields]) => {
      const old = beforeModels.get(name) ?? new Set<string>()
      return {
        name,
        added: [...fields].filter((field) => !old.has(field)).sort(),
        removed: [...old].filter((field) => !fields.has(field)).sort(),
      }
    })
    .filter((model) => model.added.length > 0 || model.removed.length > 0)

  const beforeDeps = new Map(before.dependencies.map((dep) => [dep.name, dep.version]))
  const afterDeps = new Map(after.dependencies.map((dep) => [dep.name, dep.version]))

  const names = [
    'fileCount',
    'lineCount',
    'moduleCount',
    'routeCount',
    'modelCount',
    'dependencyCount',
  ] as const
  return {
    files: change(
      before.files.map((f) => f.id),
      after.files.map((f) => f.id),
    ),
    modules: change(
      before.modules.map((m) => m.id),
      after.modules.map((m) => m.id),
    ),
    moduleEdges: change(moduleEdges(before), moduleEdges(after)),
    routes: change(before.routes.map(route), after.routes.map(route)),
    models: { ...models, changed: changedModels },
    dependencies: {
      ...change(beforeDeps.keys(), afterDeps.keys()),
      changed: [...afterDeps]
        .filter(([name, version]) => beforeDeps.has(name) && beforeDeps.get(name) !== version)
        .map(([name, version]) => ({ name, before: beforeDeps.get(name) ?? '', after: version })),
    },
    stats: Object.fromEntries(names.map((name) => [name, [before.stats[name], after.stats[name]]])),
  }
}

export function isEmptyDiff(diff: GraphDiff): boolean {
  return (
    [diff.files, diff.modules, diff.moduleEdges, diff.routes, diff.models, diff.dependencies].every(
      (part) => part.added.length === 0 && part.removed.length === 0,
    ) &&
    diff.models.changed.length === 0 &&
    diff.dependencies.changed.length === 0
  )
}

function list(title: string, sign: '+' | '-', items: string[]): string[] {
  if (items.length === 0) return []
  const shown = items.slice(0, MAX_LISTED).map((item) => `- ${sign} \`${item}\``)
  const more = items.length > MAX_LISTED ? [`- … and ${items.length - MAX_LISTED} more`] : []
  return [`**${title} (${items.length})**`, '', ...shown, ...more, '']
}

/** Markdown for a terminal, a file or a PR comment: what changed, then the architecture before and after. */
export function renderDiffMarkdown(before: AnalysisGraph, after: AnalysisGraph): string {
  const diff = diffGraphs(before, after)
  const out = [`# archmap diff: ${after.project.name}`, '']
  out.push(`Before: ${before.project.analyzedAt}. After: ${after.project.analyzedAt}.`, '')

  if (isEmptyDiff(diff)) {
    out.push(
      'No architectural changes: same files, modules, imports between modules, routes, models and dependencies.',
      '',
    )
  } else {
    out.push('## Changes', '')
    out.push('| | Before | After |', '| --- | ---: | ---: |')
    for (const [name, [was, now]] of Object.entries(diff.stats))
      if (was !== now) out.push(`| ${name} | ${was} | ${now} |`)
    out.push('')
    out.push(
      ...list('Modules added', '+', diff.modules.added),
      ...list('Modules removed', '-', diff.modules.removed),
    )
    out.push(
      ...list('Module imports added', '+', diff.moduleEdges.added),
      ...list('Module imports removed', '-', diff.moduleEdges.removed),
    )
    out.push(
      ...list('Routes added', '+', diff.routes.added),
      ...list('Routes removed', '-', diff.routes.removed),
    )
    out.push(
      ...list('Models added', '+', diff.models.added),
      ...list('Models removed', '-', diff.models.removed),
    )
    for (const model of diff.models.changed)
      out.push(
        ...list(`Model ${model.name}: fields added`, '+', model.added),
        ...list(`Model ${model.name}: fields removed`, '-', model.removed),
      )
    out.push(
      ...list('Dependencies added', '+', diff.dependencies.added),
      ...list('Dependencies removed', '-', diff.dependencies.removed),
    )
    out.push(
      ...list(
        'Dependencies changed',
        '+',
        diff.dependencies.changed.map((d) => `${d.name} ${d.before} -> ${d.after}`),
      ),
    )
    out.push(
      ...list('Files added', '+', diff.files.added),
      ...list('Files removed', '-', diff.files.removed),
    )
  }

  for (const [title, graph] of [
    ['Before', before],
    ['After', after],
  ] as const) {
    const diagram = renderSystemArchitecture(graph)
    out.push(`## ${title}: system architecture`, '')
    out.push(
      ...(diagram
        ? ['```mermaid', diagram.source, '```', ...(diagram.note ? ['', `_${diagram.note}_`] : [])]
        : ['No source files found.']),
      '',
    )
  }
  return `${out.join('\n').trimEnd()}\n`
}
