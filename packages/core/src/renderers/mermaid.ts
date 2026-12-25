import path from 'node:path'
import type { AnalysisGraph, EntryPoint, RouteNode, SystemKind } from '../graph/types.js'
import { fieldLabels } from './fields.js'

export interface Diagram {
  source: string
  /** What was left out or collapsed, shown next to the diagram. */
  note?: string
}

const MAX_MODULE_NODES = 40
const MAX_API_ROUTES = 60
const FLOW_DEPTH = 3
const FLOW_MAX_FILES = 10
const FLOW_MAX_IMPORTS_PER_FILE = 5

/** Everything from scanned code goes through this before it lands in Mermaid source. */
export function escapeLabel(text: string): string {
  // `;` goes first: the entities added below contain one.
  return text
    .replace(/;/g, '#59;')
    .replace(/%%/g, '')
    .replace(/&/g, '#amp;')
    .replace(/"/g, '#quot;')
    .replace(/</g, '#lt;')
    .replace(/>/g, '#gt;')
    .replace(/[`\\]/g, '')
    .replace(/\s+/g, ' ')
}

function identifier(text: string): string {
  return text.replace(/\[\]/g, '_list').replace(/\W/g, '_') || '_'
}

// System architecture -------------------------------------------------------

export function renderSystemArchitecture(graph: AnalysisGraph): Diagram | null {
  if (graph.modules.length === 0) return null

  const { moduleToGroup, groups, note } = groupModules(graph)
  const groupToId = new Map(groups.map((group, index) => [group.id, `m${index}`]))
  const lines = ['flowchart TB']
  for (const group of groups) {
    const files = group.fileCount === 1 ? '1 file' : `${group.fileCount} files`
    lines.push(`  ${groupToId.get(group.id)}["${escapeLabel(group.label)}<br/>${files}"]`)
  }

  const fileToModule = new Map(graph.files.map((file) => [file.id, file.moduleId]))
  const edgeKeyToCount = new Map<string, number>()
  for (const edge of graph.imports) {
    const from = moduleToGroup.get(fileToModule.get(edge.from) ?? '')
    const to = moduleToGroup.get(fileToModule.get(edge.to) ?? '')
    if (!from || !to || from === to) continue
    const key = `${groupToId.get(from)} ${groupToId.get(to)}`
    edgeKeyToCount.set(key, (edgeKeyToCount.get(key) ?? 0) + 1)
  }
  for (const [key, count] of [...edgeKeyToCount].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [from, to] = key.split(' ')
    lines.push(count > 1 ? `  ${from} -->|${count}| ${to}` : `  ${from} --> ${to}`)
  }
  return { source: lines.join('\n'), note }
}

interface ModuleGroup {
  id: string
  label: string
  fileCount: number
}

/** Keeps at most MAX_MODULE_NODES nodes by merging deep directories into their parents. */
export function groupModules(graph: AnalysisGraph) {
  const depthOf = (id: string) => (id === '.' ? 0 : id.split('/').length)
  const keyAt = (id: string, depth: number) =>
    id === '.' ? '.' : id.split('/').slice(0, depth).join('/')
  const maxDepth = Math.max(...graph.modules.map((module) => depthOf(module.id)))

  let depth = maxDepth
  while (depth > 1 && new Set(graph.modules.map((m) => keyAt(m.id, depth))).size > MAX_MODULE_NODES)
    depth--

  const moduleToGroup = new Map<string, string>()
  const idToGroup = new Map<string, ModuleGroup>()
  for (const module of graph.modules) {
    const id = keyAt(module.id, depth)
    moduleToGroup.set(module.id, id)
    const group = idToGroup.get(id) ?? { id, label: id === '.' ? '(root)' : id, fileCount: 0 }
    group.fileCount += module.fileCount
    idToGroup.set(id, group)
  }
  let groups = [...idToGroup.values()].sort((a, b) => (a.id < b.id ? -1 : 1))
  let note: string | undefined =
    depth < maxDepth
      ? `Directories deeper than ${depth} level${depth === 1 ? '' : 's'} are merged into their parent.`
      : undefined

  if (groups.length > MAX_MODULE_NODES) {
    const keep = new Set(
      [...groups]
        .sort((a, b) => b.fileCount - a.fileCount || (a.id < b.id ? -1 : 1))
        .slice(0, MAX_MODULE_NODES - 1)
        .map((g) => g.id),
    )
    const rest = groups.filter((group) => !keep.has(group.id))
    for (const [moduleId, groupId] of moduleToGroup)
      if (!keep.has(groupId)) moduleToGroup.set(moduleId, 'other')
    groups = [
      ...groups.filter((group) => keep.has(group.id)),
      {
        id: 'other',
        label: `other (${rest.length} modules)`,
        fileCount: rest.reduce((sum, g) => sum + g.fileCount, 0),
      },
    ]
    note = `Showing the ${MAX_MODULE_NODES - 1} largest modules; ${rest.length} smaller ones are merged into "other".`
  }
  return { moduleToGroup, groups, note }
}

// Data flow -------------------------------------------------------------------

const ENTRY_VERB: Record<EntryPoint['kind'], [string, string]> = {
  'http-route': ['Client', 'request'],
  'cli-main': ['User', 'run'],
  'lib-main': ['Consumer', 'import'],
  'queue-consumer': ['Queue', 'message'],
  other: ['Caller', 'call'],
}

/** Follows real import edges from the entry's file. Imports are the only call information we have, so arrows say "imports". */
export function renderDataFlow(graph: AnalysisGraph, entryPointId: string): Diagram | null {
  const entry = graph.entryPoints.find((candidate) => candidate.id === entryPointId)
  if (!entry) return null

  const fileToImports = new Map<string, string[]>()
  for (const edge of graph.imports) {
    if (edge.kind === 'type') continue
    fileToImports.set(edge.from, [...(fileToImports.get(edge.from) ?? []), edge.to])
  }
  const fileToModels = new Map<string, string[]>()
  for (const model of graph.models)
    fileToModels.set(model.fileId, [...(fileToModels.get(model.fileId) ?? []), model.name])

  const participants = [entry.fileId]
  const arrows: Array<[string, string]> = []
  let frontier = [entry.fileId]
  let truncated = false
  for (let depth = 0; depth < FLOW_DEPTH; depth++) {
    const next: string[] = []
    for (const from of frontier) {
      const targets = [...new Set(fileToImports.get(from) ?? [])].sort()
      if (targets.length > FLOW_MAX_IMPORTS_PER_FILE) truncated = true
      for (const to of targets.slice(0, FLOW_MAX_IMPORTS_PER_FILE)) {
        if (!participants.includes(to)) {
          if (participants.length >= FLOW_MAX_FILES) {
            truncated = true
            continue
          }
          participants.push(to)
          next.push(to)
        }
        arrows.push([from, to])
      }
    }
    frontier = next
  }

  const fileToId = new Map(participants.map((file, index) => [file, `p${index}`]))
  const [actor, verb] = ENTRY_VERB[entry.kind]
  const lines = ['sequenceDiagram', `  participant caller as ${actor}`]
  for (const file of participants)
    lines.push(`  participant ${fileToId.get(file)} as ${escapeLabel(file)}`)
  lines.push(`  caller->>${fileToId.get(entry.fileId)}: ${escapeLabel(`${verb} ${entry.label}`)}`)
  for (const [from, to] of arrows)
    lines.push(`  ${fileToId.get(from)}->>${fileToId.get(to)}: imports`)
  for (const file of participants) {
    const models = fileToModels.get(file)
    if (models)
      lines.push(`  Note over ${fileToId.get(file)}: ${escapeLabel(`models ${models.join(', ')}`)}`)
  }
  if (arrows.length === 0)
    lines.push(`  Note over ${fileToId.get(entry.fileId)}: no local imports found`)
  return {
    source: lines.join('\n'),
    note: truncated
      ? `Limited to ${FLOW_DEPTH} levels, ${FLOW_MAX_FILES} files and ${FLOW_MAX_IMPORTS_PER_FILE} imports per file.`
      : undefined,
  }
}

// Schema ----------------------------------------------------------------------

export function renderErDiagram(graph: AnalysisGraph): Diagram | null {
  if (graph.models.length === 0) return null
  const lines = ['erDiagram']
  const idToModel = new Map(graph.models.map((model) => [model.id, model]))

  for (const model of graph.models) {
    lines.push(`  ${identifier(model.name)} {`)
    const labels = fieldLabels(model)
    model.fields.forEach((field, index) => {
      const own = labels[index] ?? []
      const keys = own.filter((label) => label !== 'relation')
      const notes = [field.optional && 'nullable', own.includes('relation') && 'relation'].filter(
        Boolean,
      )
      const comment = notes.length ? ` "${notes.join(', ')}"` : ''
      lines.push(
        `    ${identifier(field.type)} ${identifier(field.name)}${keys.length ? ` ${keys.join(', ')}` : ''}${comment}`,
      )
    })
    lines.push('  }')
  }

  const seen = new Set<string>()
  for (const model of graph.models) {
    for (const field of model.fields) {
      const target = field.references ? idToModel.get(field.references) : undefined
      // A list field is the other side of a relation that its target already declares.
      if (!target || field.type.endsWith('[]')) continue
      const line = `  ${identifier(model.name)} }o--${field.optional ? 'o|' : '||'} ${identifier(target.name)} : "${escapeLabel(field.name)}"`
      if (!seen.has(line)) lines.push(line)
      seen.add(line)
    }
  }
  return { source: lines.join('\n') }
}

// API surface -----------------------------------------------------------------

/** The resource group of a route: its first path segment after `api` and version prefixes. */
export function resourceOf(route: RouteNode): string {
  const segments = route.path.split('/').filter((s) => s && !/^v\d+$/.test(s) && s !== 'api')
  return segments.find((segment) => !segment.startsWith(':')) ?? '/'
}

export function renderApiDiagram(graph: AnalysisGraph): Diagram | null {
  if (graph.routes.length === 0) return null
  const routes = graph.routes.slice(0, MAX_API_ROUTES)
  const resourceToRoutes = new Map<string, RouteNode[]>()
  for (const route of routes)
    resourceToRoutes.set(resourceOf(route), [
      ...(resourceToRoutes.get(resourceOf(route)) ?? []),
      route,
    ])

  const lines = ['flowchart LR']
  const handlerToId = new Map<string, string>()
  const edges: string[] = []
  let routeIndex = 0
  let resourceIndex = 0
  for (const [resource, group] of [...resourceToRoutes].sort(([a], [b]) => (a < b ? -1 : 1))) {
    lines.push(`  subgraph s${resourceIndex++}["${escapeLabel(resource)}"]`)
    for (const route of group) {
      const id = `r${routeIndex++}`
      lines.push(`    ${id}["${escapeLabel(`${route.method} ${route.path}`)}"]`)
      const handlerKey = `${route.fileId}#${route.handler ?? 'inline'}`
      if (!handlerToId.has(handlerKey)) handlerToId.set(handlerKey, `h${handlerToId.size}`)
      edges.push(`  ${id} --> ${handlerToId.get(handlerKey)}`)
    }
    lines.push('  end')
  }
  for (const [key, id] of handlerToId) {
    const [file = '', handler = ''] = key.split('#')
    const base = escapeLabel(path.posix.basename(file))
    const label = handler === 'inline' ? base : `${escapeLabel(handler)}<br/>${base}`
    lines.push(`  ${id}(["${label}"])`)
  }
  lines.push(...edges)
  return {
    source: lines.join('\n'),
    note:
      graph.routes.length > MAX_API_ROUTES
        ? `Showing ${MAX_API_ROUTES} of ${graph.routes.length} routes; the rest are in the table and the JSON.`
        : undefined,
  }
}

/** The parts of the system and how they talk. Dashed arrows are the likely ones. */
export function renderSystemDesign(graph: AnalysisGraph): Diagram | null {
  const { parts, links } = graph.system
  if (parts.length < 2) return null
  const idToNode = new Map(parts.map((part, index) => [part.id, `p${index}`]))
  const kindToShape: Record<SystemKind, [string, string]> = {
    client: ['(', ')'],
    web: ['[', ']'],
    service: ['[', ']'],
    worker: ['[', ']'],
    database: ['[(', ')]'],
    cache: ['([', '])'],
    queue: ['[[', ']]'],
    storage: ['[/', '\\]'],
    external: ['[', ']'],
  }
  const lines = ['flowchart LR']
  for (const part of parts) {
    const [open, close] = kindToShape[part.kind]
    const text = [part.name, part.tech ?? '']
      .filter((line) => line !== '')
      .map((line) => escapeLabel(line))
      .join('<br/>')
    lines.push(`  ${idToNode.get(part.id)}${open}"${text}"${close}`)
  }
  for (const link of links) {
    const [from, to] = [idToNode.get(link.from), idToNode.get(link.to)]
    if (from && to)
      lines.push(
        `  ${from} ${link.certainty === 'found' ? '-->' : '-.->'}|${escapeLabel(link.label)}| ${to}`,
      )
  }
  return { source: lines.join('\n') }
}
