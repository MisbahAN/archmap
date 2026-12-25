import dagre from '@dagrejs/dagre'
import type { AnalysisGraph, ModelNode } from '../graph/types.js'
import { groupModules } from './mermaid.js'

// Layout happens here so the browser only draws what it is given. dagre gives the same output for the same input order, and every list below is sorted first.

const MONO_CHAR = 7.8 // width of one character in the 13px monospace labels
const SMALL_CHAR = 7.3 // the same for the 12px labels
const NODE_HEIGHT = 48
const GROUP_PAD = 16
const GROUP_TITLE = 36
const MARGIN = 8

export interface ArchNode {
  label: string
  group: string
  /** path, lines, isTest */
  files: Array<[string, number, boolean]>
}

export interface ArchView {
  tests: boolean
  svg: string
  edges: Array<[string, string, number]>
}

export interface ArchLayout {
  nodes: Record<string, ArchNode>
  views: ArchView[]
  note?: string
}

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

const TEST_PATTERNS = [
  /(^|\/)(tests?|__tests__|e2e|specs?)\//i,
  /\.(test|spec)\.[cm]?[jt]sx?$/,
  /_test\.(go|py)$/,
  /(^|\/)test_[^/]+\.py$/,
  /Tests?\.(java|cs)$/,
  /_spec\.rb$/,
]

export function isTestPath(file: string): boolean {
  return TEST_PATTERNS.some((pattern) => pattern.test(file))
}

const round = (value: number) => Math.round(value * 10) / 10
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

interface Box {
  x: number
  y: number
  w: number
  h: number
}

function topFolder(id: string): string {
  return id === '.' ? '(root)' : (id.split('/')[0] ?? id)
}

/** Top folder, except that a folder holding most of the nodes (usually `src`) is split by its subfolders. */
function groupKeys(ids: string[]): Map<string, string> {
  const topToCount = new Map<string, number>()
  for (const id of ids) topToCount.set(topFolder(id), (topToCount.get(topFolder(id)) ?? 0) + 1)
  const descend = new Set(
    [...topToCount].filter(([, count]) => count > Math.max(8, ids.length / 2)).map(([top]) => top),
  )
  return new Map(
    ids.map((id) => {
      const top = topFolder(id)
      return [id, descend.has(top) ? id.split('/').slice(0, 2).join('/') : top]
    }),
  )
}

function nodeSize(label: string): { width: number; height: number } {
  return { width: Math.max(112, Math.ceil(label.length * MONO_CHAR) + 28), height: NODE_HEIGHT }
}

function edgePath(from: Box, to: Box): string {
  const bend = (a: number, b: number) => Math.max(36, Math.abs(b - a) / 2)
  if (to.x >= from.x + from.w + 8) {
    const [x1, y1, x2, y2] = [from.x + from.w, from.y + from.h / 2, to.x, to.y + to.h / 2]
    return `M${round(x1)} ${round(y1)}C${round(x1 + bend(x1, x2))} ${round(y1)} ${round(x2 - bend(x1, x2))} ${round(y2)} ${round(x2)} ${round(y2)}`
  }
  if (to.x + to.w <= from.x - 8) {
    const [x1, y1, x2, y2] = [from.x, from.y + from.h / 2, to.x + to.w, to.y + to.h / 2]
    return `M${round(x1)} ${round(y1)}C${round(x1 - bend(x1, x2))} ${round(y1)} ${round(x2 + bend(x1, x2))} ${round(y2)} ${round(x2)} ${round(y2)}`
  }
  const down = to.y > from.y
  const [x1, y1] = [from.x + from.w / 2, down ? from.y + from.h : from.y]
  const [x2, y2] = [to.x + to.w / 2, down ? to.y : to.y + to.h]
  const mid = (y1 + y2) / 2
  return `M${round(x1)} ${round(y1)}C${round(x1)} ${round(mid)} ${round(x2)} ${round(mid)} ${round(x2)} ${round(y2)}`
}

type NodeFiles = Map<string, Array<[string, number, boolean]>>

interface ViewInput {
  graph: AnalysisGraph
  nodeIds: string[]
  nodeToGroup: Map<string, string>
  groupToSize: Map<string, number>
  labelOf: (id: string) => string
  nodeToFiles: NodeFiles
  fileToNode: Map<string, string>
}

export function layoutArchitecture(graph: AnalysisGraph): ArchLayout | null {
  if (graph.modules.length === 0) return null
  const { moduleToGroup, groups, note } = groupModules(graph)

  const fileToNode = new Map<string, string>()
  const nodeToFiles: NodeFiles = new Map()
  for (const file of [...graph.files].sort((a, b) => byText(a.path, b.path))) {
    const node = moduleToGroup.get(file.moduleId)
    if (!node) continue
    fileToNode.set(file.id, node)
    nodeToFiles.set(node, [
      ...(nodeToFiles.get(node) ?? []),
      [file.path, file.lines, isTestPath(file.path)],
    ])
  }

  const nodeIds = groups.map((group) => group.id).sort(byText)
  const nodeToGroup = groupKeys(nodeIds)
  const groupToSize = new Map<string, number>()
  for (const group of nodeToGroup.values())
    groupToSize.set(group, (groupToSize.get(group) ?? 0) + 1)
  const labelOf = (id: string) => {
    const group = nodeToGroup.get(id) ?? id
    if ((groupToSize.get(group) ?? 1) === 1) return id === '.' ? '(root)' : id
    return id === group ? '(top level)' : id.slice(group.length + 1)
  }

  const nodes: Record<string, ArchNode> = {}
  for (const id of nodeIds)
    nodes[id] = {
      label: id === '.' ? '(root)' : id,
      group: nodeToGroup.get(id) ?? id,
      files: nodeToFiles.get(id) ?? [],
    }

  const input: ViewInput = {
    graph,
    nodeIds,
    nodeToGroup,
    groupToSize,
    labelOf,
    nodeToFiles,
    fileToNode,
  }
  const hasTests = [...nodeToFiles.values()].some((files) => files.some((file) => file[2]))
  const views = (hasTests ? [false, true] : [false]).map((tests) => buildView(input, tests))
  return { nodes, views, note }
}

function buildView(input: ViewInput, tests: boolean): ArchView {
  const { graph, nodeIds, nodeToGroup, groupToSize, labelOf, nodeToFiles, fileToNode } = input
  const nodeToCount = new Map<string, number>()
  for (const id of nodeIds) {
    const count = (nodeToFiles.get(id) ?? []).filter((file) => tests || !file[2]).length
    if (count > 0) nodeToCount.set(id, count)
  }
  const visible = nodeIds.filter((id) => nodeToCount.has(id))

  const edgeKeyToCount = new Map<string, number>()
  for (const edge of graph.imports) {
    if (!tests && (isTestPath(edge.from) || isTestPath(edge.to))) continue
    const from = fileToNode.get(edge.from)
    const to = fileToNode.get(edge.to)
    if (!from || !to || from === to || !nodeToCount.has(from) || !nodeToCount.has(to)) continue
    edgeKeyToCount.set(`${from}\0${to}`, (edgeKeyToCount.get(`${from}\0${to}`) ?? 0) + 1)
  }
  const edges = [...edgeKeyToCount]
    .sort(([a], [b]) => byText(a, b))
    .map(([key, count]): [string, string, number] => {
      const [from = '', to = ''] = key.split('\0')
      return [from, to, count]
    })

  // 1. Lay out the modules inside each group.
  const groupToNodes = new Map<string, string[]>()
  for (const id of visible) {
    const group = nodeToGroup.get(id) ?? id
    groupToNodes.set(group, [...(groupToNodes.get(group) ?? []), id])
  }
  const groupNames = [...groupToNodes.keys()].sort(byText)
  const inner = new Map<string, { w: number; h: number; boxes: Map<string, Box> }>()
  for (const group of groupNames) {
    const members = groupToNodes.get(group) ?? []
    const g = new dagre.graphlib.Graph()
    g.setGraph({ rankdir: 'LR', nodesep: 16, ranksep: 56, marginx: 0, marginy: 0 })
    g.setDefaultEdgeLabel(() => ({}))
    for (const id of members) g.setNode(id, nodeSize(labelOf(id)))
    for (const [from, to] of edges)
      if (members.includes(from) && members.includes(to)) g.setEdge(from, to)
    dagre.layout(g)
    const boxes = new Map<string, Box>()
    for (const id of members) {
      const node = g.node(id)
      boxes.set(id, {
        x: node.x - node.width / 2,
        y: node.y - node.height / 2,
        w: node.width,
        h: node.height,
      })
    }
    inner.set(group, { w: g.graph().width ?? 0, h: g.graph().height ?? 0, boxes })
  }

  // 2. Lay out the groups as blocks.
  const top = new dagre.graphlib.Graph()
  top.setGraph({ rankdir: 'LR', nodesep: 32, ranksep: 96, marginx: MARGIN, marginy: MARGIN })
  top.setDefaultEdgeLabel(() => ({}))
  for (const group of groupNames) {
    const content = inner.get(group)
    const boxed = (groupToSize.get(group) ?? 1) > 1
    top.setNode(group, {
      width: (content?.w ?? 0) + (boxed ? GROUP_PAD * 2 : 0),
      height: (content?.h ?? 0) + (boxed ? GROUP_PAD + GROUP_TITLE : 0),
    })
  }
  const groupEdges = new Set<string>()
  for (const [from, to] of edges) {
    const a = nodeToGroup.get(from) ?? from
    const b = nodeToGroup.get(to) ?? to
    if (a === b || groupEdges.has(`${a}\0${b}`)) continue
    groupEdges.add(`${a}\0${b}`)
    top.setEdge(a, b)
  }
  dagre.layout(top)

  // 3. Place modules at their final positions.
  const groupToBox = new Map<string, Box>()
  const nodeToBox = new Map<string, Box>()
  for (const group of groupNames) {
    const node = top.node(group)
    const outer: Box = {
      x: node.x - node.width / 2,
      y: node.y - node.height / 2,
      w: node.width,
      h: node.height,
    }
    groupToBox.set(group, outer)
    const boxed = (groupToSize.get(group) ?? 1) > 1
    for (const [id, box] of inner.get(group)?.boxes ?? [])
      nodeToBox.set(id, {
        ...box,
        x: outer.x + box.x + (boxed ? GROUP_PAD : 0),
        y: outer.y + box.y + (boxed ? GROUP_TITLE : 0),
      })
  }

  const width = Math.ceil(top.graph().width ?? 0)
  const height = Math.ceil(top.graph().height ?? 0)
  const parts: string[] = ['<g class="clusters">']
  for (const group of groupNames) {
    const box = groupToBox.get(group)
    if (!box || (groupToSize.get(group) ?? 1) < 2) continue
    parts.push(
      `<g class="cluster"><rect x="${round(box.x)}" y="${round(box.y)}" width="${round(box.w)}" height="${round(box.h)}" rx="12"/><text x="${round(box.x + GROUP_PAD)}" y="${round(box.y + 23)}">${esc(group)}</text></g>`,
    )
  }
  parts.push('</g><g class="edges">')
  for (const [from, to, count] of edges) {
    const a = nodeToBox.get(from)
    const b = nodeToBox.get(to)
    if (!a || !b) continue
    const stroke = round(Math.min(2.5, 1 + Math.log2(count) / 3))
    parts.push(
      `<path class="edge" data-from="${esc(from)}" data-to="${esc(to)}" d="${edgePath(a, b)}" stroke-width="${stroke}" marker-end="url(#arrow)"><title>${esc(from)} imports ${esc(to)} (${count})</title></path>`,
    )
  }
  parts.push('</g><g class="nodes">')
  for (const id of visible) {
    const box = nodeToBox.get(id)
    if (!box) continue
    const count = nodeToCount.get(id) ?? 0
    const files = `${count} ${count === 1 ? 'file' : 'files'}`
    parts.push(
      `<g class="node" data-id="${esc(id)}" tabindex="0" role="button" aria-label="${esc(`${id}, ${files}`)}" transform="translate(${round(box.x)} ${round(box.y)})"><rect width="${round(box.w)}" height="${round(box.h)}" rx="6"/><text class="name" x="14" y="21">${esc(labelOf(id))}</text><text class="meta" x="14" y="38">${files}</text></g>`,
    )
  }
  parts.push('</g>')
  return {
    tests,
    edges,
    svg: `<svg class="arch" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Module map">${parts.join('')}</svg>`,
  }
}

// Schema ----------------------------------------------------------------------

const MAX_FIELD_ROWS = 14
const ROW_HEIGHT = 22
const HEAD_HEIGHT = 34

function badgeOf(field: ModelNode['fields'][number]): string {
  return [
    field.primaryKey && 'PK',
    field.references && !field.type.endsWith('[]') && 'FK',
    field.unique && 'UK',
  ]
    .filter(Boolean)
    .join(' ')
}

export function layoutSchema(graph: AnalysisGraph): string | null {
  if (graph.models.length === 0) return null
  const models = [...graph.models].sort((a, b) => byText(a.id, b.id))
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'LR', nodesep: 32, ranksep: 88, marginx: MARGIN, marginy: MARGIN })
  g.setDefaultEdgeLabel(() => ({}))
  const idToModel = new Map(models.map((model) => [model.id, model]))
  const idToSize = new Map<string, { w: number; h: number; shown: number }>()
  for (const model of models) {
    const shown = Math.min(model.fields.length, MAX_FIELD_ROWS)
    const rowChars = model.fields.slice(0, shown).map((field) => {
      const badge = badgeOf(field)
      return field.name.length + field.type.length + (badge ? badge.length + 1 : 0) + 4
    })
    const w = Math.max(
      180,
      Math.ceil(Math.max(model.name.length + 4, ...rowChars) * SMALL_CHAR) + 32,
    )
    const extraRow = model.fields.length > shown ? 1 : 0
    const h = HEAD_HEIGHT + (shown + extraRow) * ROW_HEIGHT + 8
    idToSize.set(model.id, { w, h, shown })
    g.setNode(model.id, { width: w, height: h })
  }
  const relations: Array<[string, string]> = []
  for (const model of models)
    for (const field of model.fields) {
      const target = field.references ? idToModel.get(field.references) : undefined
      if (!target || field.type.endsWith('[]') || target.id === model.id) continue
      if (relations.some(([a, b]) => a === model.id && b === target.id)) continue
      relations.push([model.id, target.id])
      g.setEdge(model.id, target.id)
    }
  dagre.layout(g)

  const parts: string[] = ['<g class="edges">']
  for (const [from, to] of relations) {
    const points = (g.edge(from, to).points ?? []) as Array<{ x: number; y: number }>
    const d = points
      .map((p, index) => `${index === 0 ? 'M' : 'L'}${round(p.x)} ${round(p.y)}`)
      .join('')
    parts.push(`<path class="edge" d="${d}" stroke-width="1.5" marker-end="url(#arrow)"/>`)
  }
  parts.push('</g><g class="entities">')
  for (const model of models) {
    const node = g.node(model.id)
    const size = idToSize.get(model.id)
    if (!node || !size) continue
    const rows = model.fields.slice(0, size.shown).map((field, index) => {
      const y = HEAD_HEIGHT + index * ROW_HEIGHT + 16
      const badge = badgeOf(field)
      const type = `${esc(field.type)}${field.optional && !field.type.endsWith('?') ? '?' : ''}${badge ? ` <tspan class="key">${badge}</tspan>` : ''}`
      return `<text class="field" x="14" y="${y}">${esc(field.name)}</text><text class="type" x="${size.w - 14}" y="${y}" text-anchor="end">${type}</text>`
    })
    if (model.fields.length > size.shown)
      rows.push(
        `<text class="type" x="14" y="${HEAD_HEIGHT + size.shown * ROW_HEIGHT + 16}">+${model.fields.length - size.shown} more fields</text>`,
      )
    parts.push(
      `<g class="entity" transform="translate(${round(node.x - size.w / 2)} ${round(node.y - size.h / 2)})"><rect width="${size.w}" height="${size.h}" rx="6"/><line x1="0" x2="${size.w}" y1="${HEAD_HEIGHT}" y2="${HEAD_HEIGHT}"/><text class="name" x="14" y="22">${esc(model.name)}</text>${rows.join('')}</g>`,
    )
  }
  parts.push('</g>')
  const width = Math.ceil(g.graph().width ?? 0)
  const height = Math.ceil(g.graph().height ?? 0)
  return `<svg class="schema" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Database models">${parts.join('')}</svg>`
}
