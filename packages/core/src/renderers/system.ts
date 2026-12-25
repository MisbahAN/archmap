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
  client: 'CLIENT',
  web: 'WEB APP',
  service: 'SERVICE',
  worker: 'WORKER',
  database: 'DATABASE',
  cache: 'CACHE',
  queue: 'QUEUE',
  storage: 'FILE STORAGE',
  external: 'OUTSIDE API',
}

export interface SystemView {
  dir: Direction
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

const CAPTION_CHAR = 6.6
const BODY_HEIGHT = 68
const CYLINDER_HEIGHT = 84
const CAP = 9 // height of a cylinder's rounded top

function sizeOf(part: SystemPart): { w: number; h: number } {
  const chars = Math.max(
    part.name.length * MONO_CHAR,
    (part.tech?.length ?? 0) * SMALL_CHAR,
    (KIND_TO_CAPTION[part.kind].length + (part.addedByYou ? 14 : 0)) * CAPTION_CHAR,
  )
  const room = { queue: 52, storage: 28, cache: 24 }[part.kind as 'queue'] ?? 0
  return {
    w: Math.max(132, Math.ceil(chars) + 40 + room),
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
        const x = w - 46 + index * 14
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

/** The label sits on the longest straight run that follows the main direction. */
function labelSpot(points: Array<[number, number]>, dir: Direction): [number, number] {
  let best: [number, number] | undefined
  let bestLength = -1
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1], points[index]]
    if (!a || !b) continue
    const along = dir === 'LR' ? Math.abs(b[0] - a[0]) : Math.abs(b[1] - a[1])
    const across = dir === 'LR' ? Math.abs(b[1] - a[1]) : Math.abs(b[0] - a[0])
    if (across > 0.5 || along <= bestLength) continue
    bestLength = along
    best = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  const [first, last] = [points[0], points.at(-1)]
  return best ?? (first && last ? [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2] : [0, 0])
}

export async function layoutSystem(graph: AnalysisGraph): Promise<SystemLayout | null> {
  if (systemGap(graph)) return null
  const parts = [...graph.system.parts].sort((a, b) => byText(a.id, b.id))
  const links = graph.system.links
  const idToPart = new Map(parts.map((part) => [part.id, part]))
  const views: SystemView[] = []
  for (const dir of ['LR', 'TB'] as const) {
    const [out, into] = dir === 'LR' ? ['EAST', 'WEST'] : ['SOUTH', 'NORTH']
    const children: ElkNode[] = parts.map((part) => {
      const { w, h } = sizeOf(part)
      const ports: ElkNode['ports'] = []
      links.forEach((link, index) => {
        if (link.from === part.id)
          ports.push({ id: `out${index}`, layoutOptions: { 'elk.port.side': out } })
        if (link.to === part.id)
          ports.push({ id: `in${index}`, layoutOptions: { 'elk.port.side': into } })
      })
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
      edges: links.map((_, index) => ({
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
    const routes = links.map((link, index) => {
      const edge = idToEdge.get(`edge${index}`)
      return { from: link.from, to: link.to, points: edge ? routeOf(edge) : [] }
    })

    const idToName = (id: string) => idToPart.get(id)?.name ?? id
    const edgeSvg = links.map((link, index) => {
      const points = routes[index]?.points ?? []
      const d = roundedPath(points)
      const [lx, ly] = labelSpot(points, dir)
      const how = link.certainty === 'found' ? 'found in code or config' : 'likely'
      const label = `${link.label} from ${idToName(link.from)} to ${idToName(link.to)}, ${how}`
      return `<g class="link ${link.certainty}" data-link="${index}" data-from="${esc(link.from)}" data-to="${esc(link.to)}" tabindex="0" role="button" aria-label="${esc(label)}"><path class="hit" d="${d}"/><path class="edge ${link.certainty}" d="${d}" stroke-width="1.5" marker-end="url(#arrow)"/><text class="elabel" x="${round(lx)}" y="${round(ly)}" text-anchor="middle" dominant-baseline="central">${esc(link.label)}</text></g>`
    })
    const width = Math.ceil(result.width ?? 0)
    const height = Math.ceil(result.height ?? 0)
    const body = `<g class="edges">${edgeSvg.join('')}</g><g class="nodes">${parts.map((part) => nodeSvg(part, boxes[part.id] ?? { x: 0, y: 0, w: 0, h: 0 })).join('')}</g>`
    views.push({
      dir,
      boxes,
      routes,
      svg: `<svg class="arch system" viewBox="0 0 ${width + MARGIN} ${height + MARGIN}" width="${width + MARGIN}" height="${height + MARGIN}" role="group" aria-label="System design">${body}</svg>`,
    })
  }
  return { views }
}
