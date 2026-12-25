import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { AnalysisGraph } from '../graph/types.js'
import { fieldLabels } from './fields.js'
import { groupModules } from './mermaid.js'

// Layout happens here so the browser only draws what it is given. ELK gives the same output for the same input order, and every list below is sorted first.
// ELK routes every edge around the boxes it does not connect, and each edge gets its own port on both ends.

export const MONO_CHAR = 9 // width of one character in the 15px monospace labels
export const SMALL_CHAR = 7.3 // the same for the 12px labels
const NODE_HEIGHT = 56
const GROUP_PAD = 24
const GROUP_TITLE = 44
export const MARGIN = 8
const CORNER = 6

export const elk = new ELK()

export type Direction = 'LR' | 'TB'
type Point = [number, number]

export interface ArchNode {
  label: string
  group: string
  /** path, lines, isTest */
  files: Array<[string, number, boolean]>
}

export interface ArchView {
  tests: boolean
  dir: Direction
  svg: string
  edges: Array<[string, string, number]>
  /** Geometry for tests; never written to the report. */
  boxes: Record<string, Box>
  routes: Array<{ from: string; to: string; points: Point[] }>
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

export const round = (value: number) => Math.round(value * 10) / 10
export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export interface Box {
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

const toward = (from: Point, to: Point, distance: number): Point => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
  return [
    from[0] + ((to[0] - from[0]) / length) * distance,
    from[1] + ((to[1] - from[1]) / length) * distance,
  ]
}
const at = (point: Point) => `${round(point[0])} ${round(point[1])}`

/** A polyline with small rounded corners. */
export function roundedPath(points: Point[]): string {
  const [first] = points
  if (!first) return ''
  let d = `M${at(first)}`
  for (let index = 1; index < points.length; index++) {
    const [prev, cur, next] = [points[index - 1], points[index], points[index + 1]]
    if (!prev || !cur) continue
    if (!next) {
      d += `L${at(cur)}`
      continue
    }
    const radius = Math.min(
      CORNER,
      Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) / 2,
      Math.hypot(next[0] - cur[0], next[1] - cur[1]) / 2,
    )
    d += `L${at(toward(cur, prev, radius))}Q${at(cur)} ${at(toward(cur, next, radius))}`
  }
  return d
}

export function routeOf(edge: ElkExtendedEdge): Point[] {
  const section = edge.sections?.[0]
  if (!section) return []
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(
    (point): Point => [point.x, point.y],
  )
}

const boxOf = (node: ElkNode): Box => ({
  x: node.x ?? 0,
  y: node.y ?? 0,
  w: node.width ?? 0,
  h: node.height ?? 0,
})

export function layoutOptions(
  dir: Direction,
  gap: number,
  layerGap: number,
): Record<string, string> {
  return {
    'elk.algorithm': 'layered',
    'elk.direction': dir === 'LR' ? 'RIGHT' : 'DOWN',
    'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.json.edgeCoords': 'ROOT',
    'elk.json.shapeCoords': 'ROOT',
    'elk.padding': `[top=${MARGIN},left=${MARGIN},bottom=${MARGIN},right=${MARGIN}]`,
    'elk.spacing.nodeNode': String(gap),
    'elk.spacing.edgeNode': '14',
    'elk.spacing.edgeEdge': '10',
    'elk.layered.spacing.nodeNodeBetweenLayers': String(layerGap),
    'elk.layered.spacing.edgeNodeBetweenLayers': '14',
    'elk.layered.spacing.edgeEdgeBetweenLayers': '10',
  }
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

export async function layoutArchitecture(graph: AnalysisGraph): Promise<ArchLayout | null> {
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
  const views: ArchView[] = []
  for (const tests of hasTests ? [false, true] : [false])
    for (const dir of ['LR', 'TB'] as const) views.push(await buildView(input, tests, dir))
  return { nodes, views, note }
}

async function buildView(input: ViewInput, tests: boolean, dir: Direction): Promise<ArchView> {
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

  // Each edge leaves and enters its modules through a port of its own, so no two arrows share an end.
  const [out, into] = dir === 'LR' ? ['EAST', 'WEST'] : ['SOUTH', 'NORTH']
  const moduleNode = (id: string): ElkNode => {
    const size = nodeSize(labelOf(id))
    const ports: ElkNode['ports'] = []
    edges.forEach(([from, to], index) => {
      if (from === id) ports.push({ id: `out${index}`, layoutOptions: { 'elk.port.side': out } })
      if (to === id) ports.push({ id: `in${index}`, layoutOptions: { 'elk.port.side': into } })
    })
    return {
      id,
      ...size,
      ports,
      layoutOptions: {
        'elk.portConstraints': 'FIXED_SIDE',
        'elk.nodeSize.constraints': '[PORTS, MINIMUM_SIZE]',
        'elk.nodeSize.minimum': `(${size.width}, ${size.height})`,
        'elk.portAlignment.default': 'DISTRIBUTED',
      },
    }
  }
  const groupToMembers = new Map<string, string[]>()
  for (const id of visible) {
    const group = nodeToGroup.get(id) ?? id
    groupToMembers.set(group, [...(groupToMembers.get(group) ?? []), id])
  }
  // Groups with no imports at all go last, so they do not push the connected diagram away.
  const linked = new Set(edges.flatMap(([from, to]) => [from, to]))
  const isLinked = (group: string) => (groupToMembers.get(group) ?? []).some((id) => linked.has(id))
  const groupNames = [...groupToMembers.keys()].sort(
    (a, b) => Number(isLinked(b)) - Number(isLinked(a)) || byText(a, b),
  )
  const isBoxed = (group: string) => (groupToSize.get(group) ?? 1) > 1
  const groupNode = (group: string): ElkNode => {
    const members = (groupToMembers.get(group) ?? []).map(moduleNode)
    if (!isBoxed(group)) return members[0] ?? { id: group }
    return {
      id: `group:${group}`,
      children: members,
      layoutOptions: {
        'elk.padding': `[top=${GROUP_TITLE},left=${GROUP_PAD},bottom=${GROUP_PAD},right=${GROUP_PAD}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${group.length * 8 + GROUP_PAD * 4}, 0)`,
      },
    }
  }
  const options = layoutOptions(dir, dir === 'LR' ? 20 : 14, dir === 'LR' ? 72 : 56)
  const root: ElkNode = {
    id: 'root',
    layoutOptions: options,
    children: groupNames.filter(isLinked).map(groupNode),
    edges: edges.map((_, index) => ({
      id: `edge${index}`,
      sources: [`out${index}`],
      targets: [`in${index}`],
    })),
  }
  const result = await elk.layout(root)

  const boxes: Record<string, Box> = {}
  const groupToBox = new Map<string, Box>()
  const place = (child: ElkNode, dx: number, dy: number) => {
    const moved = (node: ElkNode): Box => {
      const box = boxOf(node)
      return { ...box, x: box.x + dx, y: box.y + dy }
    }
    if (child.id.startsWith('group:')) {
      groupToBox.set(child.id.slice('group:'.length), moved(child))
      for (const member of child.children ?? []) boxes[member.id] = moved(member)
    } else boxes[child.id] = moved(child)
  }
  for (const child of result.children ?? []) place(child, 0, 0)

  // Groups with no imports sit in rows under the connected diagram.
  let width = Math.ceil(result.width ?? 0)
  let height = Math.ceil(result.height ?? 0)
  const rowWidth = Math.max(width, 720)
  let [x, y, rowHeight] = [MARGIN, height ? height + 8 : MARGIN + 8, 0]
  for (const group of groupNames.filter((name) => !isLinked(name))) {
    const [block] =
      (await elk.layout({ id: 'block', layoutOptions: options, children: [groupNode(group)] }))
        .children ?? []
    if (!block) continue
    const [w, h] = [block.width ?? 0, block.height ?? 0]
    if (x > MARGIN && x + w > rowWidth) [x, y, rowHeight] = [MARGIN, y + rowHeight + 16, 0]
    place(block, x - (block.x ?? 0), y - (block.y ?? 0))
    x += w + 16
    rowHeight = Math.max(rowHeight, h)
    width = Math.max(width, Math.ceil(x - 16 + MARGIN))
    height = Math.ceil(y + rowHeight + MARGIN)
  }
  const idToEdge = new Map((result.edges ?? []).map((edge) => [edge.id, edge]))
  const routes = edges.map(([from, to], index) => {
    const edge = idToEdge.get(`edge${index}`)
    return { from, to, points: edge ? routeOf(edge) : [] }
  })

  const parts: string[] = ['<g class="clusters">']
  for (const group of groupNames) {
    const box = groupToBox.get(group)
    if (!box) continue
    parts.push(
      `<g class="cluster"><rect x="${round(box.x)}" y="${round(box.y)}" width="${round(box.w)}" height="${round(box.h)}" rx="12"/><text x="${round(box.x + GROUP_PAD)}" y="${round(box.y + 27)}">${esc(group)}</text></g>`,
    )
  }
  parts.push('</g><g class="edges">')
  edges.forEach(([from, to, count], index) => {
    const stroke = round(Math.min(2.5, 1 + Math.log2(count) / 3))
    parts.push(
      `<path class="edge" data-from="${esc(from)}" data-to="${esc(to)}" d="${roundedPath(routes[index]?.points ?? [])}" stroke-width="${stroke}" marker-end="url(#arrow)"><title>${esc(from)} imports ${esc(to)} (${count})</title></path>`,
    )
  })
  parts.push('</g><g class="nodes">')
  for (const id of visible) {
    const box = boxes[id]
    if (!box) continue
    const count = nodeToCount.get(id) ?? 0
    const files = `${count} ${count === 1 ? 'file' : 'files'}`
    parts.push(
      `<g class="node" data-id="${esc(id)}" tabindex="0" role="button" aria-label="${esc(`${id}, ${files}`)}" transform="translate(${round(box.x)} ${round(box.y)})"><rect width="${round(box.w)}" height="${round(box.h)}" rx="6"/><text class="name" x="14" y="24">${esc(labelOf(id))}</text><text class="meta" x="14" y="44">${files}</text></g>`,
    )
  }
  parts.push('</g>')
  return {
    tests,
    dir,
    edges,
    boxes,
    routes,
    svg: `<svg class="arch" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Module map">${parts.join('')}</svg>`,
  }
}

// Schema ----------------------------------------------------------------------

const MAX_FIELD_ROWS = 14
const ROW_HEIGHT = 22
const HEAD_HEIGHT = 34

export async function layoutSchema(graph: AnalysisGraph): Promise<string | null> {
  if (graph.models.length === 0) return null
  const models = [...graph.models].sort((a, b) => byText(a.id, b.id))
  const idToModel = new Map(models.map((model) => [model.id, model]))
  const idToSize = new Map<string, { w: number; h: number; shown: number }>()
  const children: ElkNode[] = []
  for (const model of models) {
    const shown = Math.min(model.fields.length, MAX_FIELD_ROWS)
    const labels = fieldLabels(model)
    const rowChars = model.fields.slice(0, shown).map((field, index) => {
      const badge = (labels[index] ?? []).join(' ')
      return field.name.length + field.type.length + (badge ? badge.length + 1 : 0) + 4
    })
    const w = Math.max(
      180,
      Math.ceil(Math.max(model.name.length + 4, ...rowChars) * SMALL_CHAR) + 32,
    )
    const extraRow = model.fields.length > shown ? 1 : 0
    const h = HEAD_HEIGHT + (shown + extraRow) * ROW_HEIGHT + 8
    idToSize.set(model.id, { w, h, shown })
    children.push({ id: model.id, width: w, height: h })
  }
  const relations: Array<[string, string]> = []
  for (const model of models)
    for (const field of model.fields) {
      const target = field.references ? idToModel.get(field.references) : undefined
      if (!target || field.type.endsWith('[]') || target.id === model.id) continue
      if (relations.some(([a, b]) => a === model.id && b === target.id)) continue
      relations.push([model.id, target.id])
    }
  const root: ElkNode = {
    id: 'root',
    layoutOptions: layoutOptions('LR', 32, 88),
    children,
    edges: relations.map(([from, to], index) => ({
      id: `edge${index}`,
      sources: [from],
      targets: [to],
    })),
  }
  const result = await elk.layout(root)
  const idToNode = new Map((result.children ?? []).map((node) => [node.id, node]))

  const parts: string[] = ['<g class="edges">']
  const idToEdge = new Map((result.edges ?? []).map((edge) => [edge.id, edge]))
  relations.forEach((_, index) => {
    const edge = idToEdge.get(`edge${index}`)
    parts.push(
      `<path class="edge" d="${roundedPath(edge ? routeOf(edge) : [])}" stroke-width="1.5" marker-end="url(#arrow)"/>`,
    )
  })
  parts.push('</g><g class="entities">')
  for (const model of models) {
    const node = idToNode.get(model.id)
    const size = idToSize.get(model.id)
    if (!node || !size) continue
    const labels = fieldLabels(model)
    const rows = model.fields.slice(0, size.shown).map((field, index) => {
      const y = HEAD_HEIGHT + index * ROW_HEIGHT + 16
      const badge = (labels[index] ?? []).join(' ')
      const type = `${esc(field.type)}${field.optional && !field.type.endsWith('?') ? '?' : ''}${badge ? ` <tspan class="key">${badge}</tspan>` : ''}`
      return `<text class="field" x="14" y="${y}">${esc(field.name)}</text><text class="type" x="${size.w - 14}" y="${y}" text-anchor="end">${type}</text>`
    })
    if (model.fields.length > size.shown)
      rows.push(
        `<text class="type" x="14" y="${HEAD_HEIGHT + size.shown * ROW_HEIGHT + 16}">+${model.fields.length - size.shown} more fields</text>`,
      )
    parts.push(
      `<g class="entity" transform="translate(${round(node.x ?? 0)} ${round(node.y ?? 0)})"><rect width="${size.w}" height="${size.h}" rx="6"/><line x1="0" x2="${size.w}" y1="${HEAD_HEIGHT}" y2="${HEAD_HEIGHT}"/><text class="name" x="14" y="22">${esc(model.name)}</text>${rows.join('')}</g>`,
    )
  }
  parts.push('</g>')
  const width = Math.ceil(result.width ?? 0)
  const height = Math.ceil(result.height ?? 0)
  return `<svg class="schema" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="group" aria-label="Database models">${parts.join('')}</svg>`
}
