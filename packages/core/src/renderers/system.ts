import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { AnalysisGraph, SystemKind, SystemLink, SystemPart } from '../graph/types.js'
import {
  type Box,
  byText,
  type Direction,
  elk,
  esc,
  layoutOptions,
  MARGIN,
  MONO_CHAR,
  round,
  roundedPath,
  routeOf,
} from './layout.js'

// The system design view: boxes by role, left to right, arrows named by how the two talk.
// It reuses the module map's engine, so fonts, colours and arrow routing match.

const MIN_PARTS = 2

export const KIND_TO_CAPTION: Record<SystemKind, string> = {
  client: 'Client',
  web: 'Web app',
  service: 'Service',
  worker: 'Worker',
  database: 'Database',
  cache: 'Cache',
  queue: 'Queue',
  storage: 'File storage',
  external: 'Outside API',
}

export interface SystemView {
  dir: Direction
  /** True for the view that also draws the dev-only parts. */
  dev: boolean
  svg: string
  boxes: Record<string, Box>
  routes: Array<{ from: string; to: string; points: Array<[number, number]> }>
  /** Geometry for tests: where each arrow's label sits, in the same order as the routes. */
  labels: Array<{ x: number; y: number; w: number; h: number }>
}

export interface SystemLayout {
  views: SystemView[]
}

/** Why there is nothing to draw, or null when there is. */
export function systemGap(graph: AnalysisGraph): string | null {
  const count = graph.system.parts.length
  if (count >= MIN_PARTS) return null
  return `archmap found ${count === 0 ? 'no parts' : 'only one part'} it can prove from docker-compose, a Dockerfile, vercel.json, render.yaml or the code, and a system needs at least ${MIN_PARTS}.`
}

const TECH_CHAR = 6.5 // width of one character in the 12px tech line
const CAPTION_CHAR = 6.2
const BODY_HEIGHT = 68
const CYLINDER_HEIGHT = 84
const CAP = 9 // height of a cylinder's rounded top

function sizeOf(part: SystemPart): { w: number; h: number } {
  const chars = Math.max(
    part.name.length * MONO_CHAR,
    (part.tech?.length ?? 0) * TECH_CHAR,
    (KIND_TO_CAPTION[part.kind].length + (part.addedByYou ? 14 : 0)) * CAPTION_CHAR,
  )
  const room = { queue: 36, storage: 28, cache: 24 }[part.kind as 'queue'] ?? 0
  return {
    w: Math.max(124, Math.ceil(chars) + 28 + room),
    h: part.kind === 'database' || part.kind === 'storage' ? CYLINDER_HEIGHT : BODY_HEIGHT,
  }
}

function shape(part: SystemPart, w: number, h: number): string {
  switch (part.kind) {
    case 'database': {
      const rx = w / 2
      return `<path d="M0 ${CAP}A${rx} ${CAP} 0 0 1 ${w} ${CAP}V${h - CAP}A${rx} ${CAP} 0 0 1 0 ${h - CAP}Z"/><path class="inner" d="M0 ${CAP}A${rx} ${CAP} 0 0 0 ${w} ${CAP}"/>`
    }
    case 'cache':
      return `<rect width="${w}" height="${h}" rx="${h / 2}"/>`
    case 'queue': {
      const slots = [0, 1, 2].map((index) => {
        const x = w - 32 + index * 10
        return `<line class="inner" x1="${x}" x2="${x}" y1="12" y2="${h - 12}"/>`
      })
      return `<rect width="${w}" height="${h}" rx="6"/>${slots.join('')}`
    }
    case 'storage':
      return `<path d="M0 0H${w}L${w - 14} ${h}H14Z"/><path class="inner" d="M2 12H${w - 2}"/>`
    case 'client':
      return `<rect width="${w}" height="${h}" rx="18"/>`
    default:
      return `<rect width="${w}" height="${h}" rx="6"/>`
  }
}

function nodeSvg(part: SystemPart, box: Box): string {
  // The cylinder's top and the tray's top line leave room above the first line of text.
  const raised = part.kind === 'database' ? 12 : part.kind === 'storage' ? 10 : 0
  const x = part.kind === 'storage' ? 24 : 16
  const tech = part.tech
    ? `<text class="meta" x="${x}" y="${56 + raised}">${esc(part.tech)}</text>`
    : ''
  const added = part.addedByYou
    ? `<text class="badge" x="${round(box.w - 12)}" y="${18 + raised}" text-anchor="end">added by you</text>`
    : ''
  const label = `${part.name}, ${KIND_TO_CAPTION[part.kind].toLowerCase()}${part.tech ? `, ${part.tech}` : ''}`
  return `<g class="node ${part.kind}" data-id="${esc(part.id)}" tabindex="0" role="button" aria-label="${esc(label)}" transform="translate(${round(box.x)} ${round(box.y)})">${shape(part, box.w, box.h)}<text class="role" x="${x}" y="${18 + raised}">${KIND_TO_CAPTION[part.kind]}</text>${added}<text class="name" x="${x}" y="${38 + raised}">${esc(part.name)}</text>${tech}</g>`
}

interface Arrow {
  from: string
  to: string
  label: string
  certainty: 'found' | 'likely'
  /** Positions in the whole link list. Several arrows between the same two boxes in one direction are drawn as one. */
  indices: number[]
}

/** Same start, end and direction become one arrow with the labels joined. */
function arrowsOf(links: SystemLink[], visible: Set<string>): Arrow[] {
  const keyToArrow = new Map<string, Arrow & { labels: string[] }>()
  for (const [index, link] of links.entries()) {
    if (!visible.has(link.from) || !visible.has(link.to)) continue
    const key = `${link.from}\u0000${link.to}`
    const known = keyToArrow.get(key)
    if (known) {
      known.indices.push(index)
      if (!known.labels.includes(link.label)) known.labels.push(link.label)
      if (link.certainty === 'found') known.certainty = 'found'
    } else keyToArrow.set(key, { ...link, labels: [link.label], indices: [index] })
  }
  return [...keyToArrow.values()].map(({ labels, ...arrow }) => ({
    from: arrow.from,
    to: arrow.to,
    certainty: arrow.certainty,
    indices: arrow.indices,
    label: labels.join(', '),
  }))
}

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const LABEL_CHAR = 6.6 // width of one character in the 12px arrow labels
const LABEL_HEIGHT = 18

/** The room an arrow label takes, halo included. */
export const labelSize = (text: string) => ({
  w: Math.ceil(text.length * LABEL_CHAR) + 12,
  h: LABEL_HEIGHT,
})

type Point = [number, number]

const flat = (a: Point, b: Point) => a[1] === b[1]
const EPS = 0.5

/** Does a straight horizontal or vertical run pass through the rectangle? */
function runHits(a: Point, b: Point, rect: Rect): boolean {
  const [x1, x2] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
  const [y1, y2] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
  return x1 < rect.x + rect.w && x2 > rect.x && y1 < rect.y + rect.h && y2 > rect.y
}

/** Interior crossings between two arrows; touching at an end does not count. */
function crossings(one: Point[], two: Point[]): number {
  let count = 0
  for (let i = 1; i < one.length; i++) {
    const [a, b] = [one[i - 1], one[i]]
    if (!a || !b) continue
    for (let j = 1; j < two.length; j++) {
      const [c, d] = [two[j - 1], two[j]]
      if (!c || !d) continue
      if (flat(a, b) === flat(c, d)) continue
      const [h1, h2, v1, v2] = flat(a, b) ? [a, b, c, d] : [c, d, a, b]
      const x = v1[0]
      const y = h1[1]
      const inside = (value: number, p: number, q: number) =>
        value > Math.min(p, q) + EPS && value < Math.max(p, q) - EPS
      if (inside(x, h1[0], h2[0]) && inside(y, v1[1], v2[1])) count++
    }
  }
  return count
}

function crossingCount(routes: Point[][]): number {
  let count = 0
  for (let i = 0; i < routes.length; i++)
    for (let j = i + 1; j < routes.length; j++) {
      const [one, two] = [routes[i], routes[j]]
      if (one && two) count += crossings(one, two)
    }
  return count
}

// Layouts to try, in order. The first one that draws no crossings wins; else the one with the fewest.
const VARIANTS: Array<Record<string, string>> = [
  {},
  { 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES' },
  { 'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX' },
  { 'elk.randomSeed': '3', 'elk.layered.thoroughness': '30' },
  { 'elk.randomSeed': '7', 'elk.layered.thoroughness': '30' },
  { 'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP', 'elk.randomSeed': '11' },
  { 'elk.layered.nodePlacement.strategy': 'LINEAR_SEGMENTS', 'elk.randomSeed': '5' },
]

interface Placed {
  result: ElkNode
  routes: Point[][]
  labels: Rect[]
}

async function place(roots: ElkNode[], count: number): Promise<Placed> {
  let best: (Placed & { score: number }) | null = null
  for (const [root, variant] of roots.flatMap((one) =>
    VARIANTS.map((two) => [one, two] as const),
  )) {
    // ELK writes its answer into the graph it is given, so every try gets its own copy.
    const copy = structuredClone(root)
    const result = await elk.layout({
      ...copy,
      layoutOptions: { ...copy.layoutOptions, ...variant },
    })
    const idToEdge = new Map<string, ElkExtendedEdge>(
      (result.edges ?? []).map((edge) => [edge.id, edge]),
    )
    const routes: Point[][] = []
    const labels: Rect[] = []
    for (let at = 0; at < count; at++) {
      const edge = idToEdge.get(`edge${at}`)
      routes.push(edge ? routeOf(edge) : [])
      const label = edge?.labels?.[0]
      labels.push({
        x: label?.x ?? 0,
        y: label?.y ?? 0,
        w: label?.width ?? 0,
        h: label?.height ?? 0,
      })
    }
    const score = crossingCount(routes)
    if (!best || score < best.score) best = { result, routes, labels, score }
    if (score === 0) break
  }
  if (!best) throw new Error('no layout')
  return best
}

export async function layoutSystem(graph: AnalysisGraph): Promise<SystemLayout | null> {
  if (systemGap(graph)) return null
  const allParts = [...graph.system.parts].sort((a, b) => byText(a.id, b.id))
  const idToPart = new Map(allParts.map((part) => [part.id, part]))
  const hasDev = allParts.some((part) => part.dev)
  const views: SystemView[] = []
  for (const [dir, dev] of [
    ['LR', false],
    ['TB', false],
    ...(hasDev
      ? ([
          ['LR', true],
          ['TB', true],
        ] as const)
      : []),
  ] as Array<[Direction, boolean]>) {
    const parts = dev ? allParts : allParts.filter((part) => !part.dev)
    const visible = new Set(parts.map((part) => part.id))
    const arrows = arrowsOf(graph.system.links, visible)
    // Every box is as wide as the widest, so each column lines up.
    const width = Math.max(...parts.map((part) => sizeOf(part).w))
    const [out, into] = dir === 'LR' ? ['EAST', 'WEST'] : ['SOUTH', 'NORTH']
    // Client first and outside APIs last reads best; only when that forces a crossing are they freed.
    const rootFor = (pinEnds: boolean): ElkNode => {
      const children: ElkNode[] = parts.map((part) => {
        const { h } = sizeOf(part)
        const ports: ElkNode['ports'] = []
        arrows.forEach((arrow, at) => {
          if (arrow.from === part.id)
            ports.push({ id: `out${at}`, layoutOptions: { 'elk.port.side': out } })
          if (arrow.to === part.id)
            ports.push({ id: `in${at}`, layoutOptions: { 'elk.port.side': into } })
        })
        const edgeOfLayout: Record<string, string> = !pinEnds
          ? {}
          : part.kind === 'client'
            ? { 'elk.layered.layering.layerConstraint': 'FIRST' }
            : part.kind === 'external'
              ? { 'elk.layered.layering.layerConstraint': 'LAST' }
              : {}
        return {
          id: part.id,
          width,
          height: h,
          ports,
          layoutOptions: {
            'elk.portConstraints': 'FIXED_SIDE',
            'elk.nodeSize.constraints': '[PORTS, MINIMUM_SIZE]',
            'elk.nodeSize.minimum': `(${width}, ${h})`,
            'elk.portAlignment.default': 'DISTRIBUTED',
            ...edgeOfLayout,
          },
        }
      })
      return {
        id: 'root',
        layoutOptions: {
          ...layoutOptions(dir, dir === 'LR' ? 28 : 24, 12),
        },
        children,
        edges: arrows.map((arrow, at) => {
          const { w, h } = labelSize(arrow.label)
          return {
            id: `edge${at}`,
            sources: [`out${at}`],
            targets: [`in${at}`],
            labels: [
              {
                id: `label${at}`,
                text: arrow.label,
                width: w,
                height: h,
                layoutOptions: {
                  'elk.edgeLabels.placement': 'CENTER',
                  'elk.edgeLabels.inline': 'true',
                },
              },
            ],
          }
        }),
      }
    }
    const roots = [rootFor(true), rootFor(false)]
    const { result, routes, labels } = await place(roots, arrows.length)
    const boxes: Record<string, Box> = {}
    for (const child of result.children ?? [])
      boxes[child.id] = {
        x: child.x ?? 0,
        y: child.y ?? 0,
        w: child.width ?? 0,
        h: child.height ?? 0,
      }

    const idToName = (id: string) => idToPart.get(id)?.name ?? id
    const edgeSvg = arrows.map((arrow, at) => {
      const d = roundedPath(routes[at] ?? [])
      const rect = labels[at] ?? { x: 0, y: 0, w: 0, h: 0 }
      const [lx, ly] = [rect.x + rect.w / 2, rect.y + rect.h / 2]
      const how = arrow.certainty === 'found' ? 'found in code or config' : 'likely'
      const label = `${arrow.label} from ${idToName(arrow.from)} to ${idToName(arrow.to)}, ${how}`
      // data-link is the arrow's first link; the report finds the others from the two ends.
      return `<g class="link ${arrow.certainty}" data-link="${arrow.indices[0]}" data-from="${esc(arrow.from)}" data-to="${esc(arrow.to)}" tabindex="0" role="button" aria-label="${esc(label)}"><path class="hit" d="${d}"/><path class="edge ${arrow.certainty}" d="${d}" stroke-width="1.5" marker-end="url(#arrow)"/><text class="elabel" x="${round(lx)}" y="${round(ly)}" text-anchor="middle" dominant-baseline="central">${esc(arrow.label)}</text></g>`
    })
    const [svgWidth, svgHeight] = [Math.ceil(result.width ?? 0), Math.ceil(result.height ?? 0)]
    const body = `<g class="edges">${edgeSvg.join('')}</g><g class="nodes">${parts.map((part) => nodeSvg(part, boxes[part.id] ?? { x: 0, y: 0, w: 0, h: 0 })).join('')}</g>`
    views.push({
      dir,
      dev,
      boxes,
      routes: arrows.map((arrow, at) => ({
        from: arrow.from,
        to: arrow.to,
        points: routes[at] ?? [],
      })),
      labels,
      svg: `<svg class="arch system" viewBox="0 0 ${svgWidth + MARGIN} ${svgHeight + MARGIN}" width="${svgWidth + MARGIN}" height="${svgHeight + MARGIN}" role="group" aria-label="System design">${body}</svg>`,
    })
  }
  return { views }
}
