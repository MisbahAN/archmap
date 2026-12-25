import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { AnalysisGraph, SystemKind, SystemPart } from '../graph/types.js'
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
  SMALL_CHAR,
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

const CAPTION_CHAR = 6.2
const BODY_HEIGHT = 68
const CYLINDER_HEIGHT = 84
const CAP = 9 // height of a cylinder's rounded top

function sizeOf(part: SystemPart): { w: number; h: number } {
  const chars = Math.max(
    part.name.length * MONO_CHAR,
    (part.tech?.length ?? 0) * SMALL_CHAR,
    (KIND_TO_CAPTION[part.kind].length + (part.addedByYou ? 14 : 0)) * CAPTION_CHAR,
  )
  const room = { queue: 36, storage: 28, cache: 24 }[part.kind as 'queue'] ?? 0
  return {
    w: Math.max(124, Math.ceil(chars) + 30 + room),
    h: part.kind === 'database' ? CYLINDER_HEIGHT : BODY_HEIGHT,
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
  const raised = part.kind === 'database' ? 12 : 0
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

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Label spots along the straight runs that follow the main direction, longest run first. */
function labelSpots(points: Array<[number, number]>, dir: Direction): Array<[number, number]> {
  const runs: Array<{ length: number; a: [number, number]; b: [number, number] }> = []
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]]
    if (!a || !b) continue
    const along = dir === 'LR' ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1])
    const across = dir === 'LR' ? Math.abs(b[1] - a[1]) : Math.abs(b[0] - a[0])
    if (across <= 0.5 && along > 0) runs.push({ length: along, a, b })
  }
  runs.sort((x, y) => y.length - x.length)
  const spots = runs.flatMap(({ a, b }) =>
    [0.5, 0.3, 0.7, 0.18, 0.82].map((t): [number, number] => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ]),
  )
  const [first, last] = [points[0], points.at(-1)]
  if (first && last) spots.push([(first[0] + last[0]) / 2, (first[1] + last[1]) / 2])
  return spots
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
    // Arrows keep their number in the whole list, so the report can find them again.
    const links = graph.system.links
      .map((link, index) => ({ link, index }))
      .filter(({ link }) => visible.has(link.from) && visible.has(link.to))
    // Every box is as wide as the widest, so each column lines up.
    const width = Math.max(...parts.map((part) => sizeOf(part).w))
    const [out, into] = dir === 'LR' ? ['EAST', 'WEST'] : ['SOUTH', 'NORTH']
    const children: ElkNode[] = parts.map((part) => {
      const { h } = sizeOf(part)
      const w = width
      const ports: ElkNode['ports'] = []
      for (const { link, index } of links) {
        if (link.from === part.id)
          ports.push({ id: `out${index}`, layoutOptions: { 'elk.port.side': out } })
        if (link.to === part.id)
          ports.push({ id: `in${index}`, layoutOptions: { 'elk.port.side': into } })
      }
      const edgeOfLayout: Record<string, string> =
        part.kind === 'client'
          ? { 'elk.layered.layering.layerConstraint': 'FIRST' }
          : part.kind === 'external'
            ? { 'elk.layered.layering.layerConstraint': 'LAST' }
            : {}
      return {
        id: part.id,
        width: w,
        height: h,
        ports,
        layoutOptions: {
          'elk.portConstraints': 'FIXED_SIDE',
          'elk.nodeSize.constraints': '[PORTS, MINIMUM_SIZE]',
          'elk.nodeSize.minimum': `(${w}, ${h})`,
          'elk.portAlignment.default': 'DISTRIBUTED',
          ...edgeOfLayout,
        },
      }
    })
    const root: ElkNode = {
      id: 'root',
      layoutOptions: layoutOptions(dir, dir === 'LR' ? 28 : 24, dir === 'LR' ? 132 : 84),
      children,
      edges: links.map(({ index }) => ({
        id: `edge${index}`,
        sources: [`out${index}`],
        targets: [`in${index}`],
      })),
    }
    const result = await elk.layout(root)
    const boxes: Record<string, Box> = {}
    for (const child of result.children ?? [])
      boxes[child.id] = {
        x: child.x ?? 0,
        y: child.y ?? 0,
        w: child.width ?? 0,
        h: child.height ?? 0,
      }
    const idToEdge = new Map<string, ElkExtendedEdge>(
      (result.edges ?? []).map((edge) => [edge.id, edge]),
    )
    const routes = links.map(({ link, index }) => {
      const edge = idToEdge.get(`edge${index}`)
      return { from: link.from, to: link.to, points: edge ? routeOf(edge) : [] }
    })
    const placed: Rect[] = Object.values(boxes).map(({ x, y, w, h }) => ({ x, y, w, h }))
    const segments = routes.flatMap(({ points }, at) =>
      points.slice(1).map((point, index): Rect & { at: number } => {
        const [from, to] = [points[index] ?? point, point]
        return {
          at,
          x: Math.min(from[0], to[0]) - 1,
          y: Math.min(from[1], to[1]) - 1,
          w: Math.abs(from[0] - to[0]) + 2,
          h: Math.abs(from[1] - to[1]) + 2,
        }
      }),
    )

    const idToName = (id: string) => idToPart.get(id)?.name ?? id
    const edgeSvg = links.map(({ link, index: number }, at) => {
      const points = routes[at]?.points ?? []
      const d = roundedPath(points)
      const size = { w: link.label.length * 6.8 + 16, h: 20 }
      const spots = labelSpots(points, dir)
      // Never on a box or another label; among those, the spot that hides the fewest other arrows.
      const cost = ([x, y]: [number, number]) => {
        const rect = { x: x - size.w / 2, y: y - size.h / 2, ...size }
        const hidden = segments.filter(
          (segment) => segment.at !== at && overlaps(rect, segment),
        ).length
        return (placed.some((other) => overlaps(rect, other)) ? 1000 : 0) + hidden
      }
      const [lx, ly] = [...spots].sort((one, two) => cost(one) - cost(two))[0] ?? [0, 0]
      placed.push({ x: lx - size.w / 2, y: ly - size.h / 2, ...size })
      const how = link.certainty === 'found' ? 'found in code or config' : 'likely'
      const label = `${link.label} from ${idToName(link.from)} to ${idToName(link.to)}, ${how}`
      return `<g class="link ${link.certainty}" data-link="${number}" data-from="${esc(link.from)}" data-to="${esc(link.to)}" tabindex="0" role="button" aria-label="${esc(label)}"><path class="hit" d="${d}"/><path class="edge ${link.certainty}" d="${d}" stroke-width="1.5" marker-end="url(#arrow)"/><text class="elabel" x="${round(lx)}" y="${round(ly)}" text-anchor="middle" dominant-baseline="central">${esc(link.label)}</text></g>`
    })
    const [svgWidth, svgHeight] = [Math.ceil(result.width ?? 0), Math.ceil(result.height ?? 0)]
    const body = `<g class="edges">${edgeSvg.join('')}</g><g class="nodes">${parts.map((part) => nodeSvg(part, boxes[part.id] ?? { x: 0, y: 0, w: 0, h: 0 })).join('')}</g>`
    views.push({
      dir,
      dev,
      boxes,
      routes,
      svg: `<svg class="arch system" viewBox="0 0 ${svgWidth + MARGIN} ${svgHeight + MARGIN}" width="${svgWidth + MARGIN}" height="${svgHeight + MARGIN}" role="group" aria-label="System design">${body}</svg>`,
    })
  }
  return { views }
}
