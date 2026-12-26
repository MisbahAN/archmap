// Fails when an arrow runs through a box it does not connect, or when two arrows share an end.
// Standalone: `node tests/layout-check.mjs <project dir>...` checks real projects too.
import path from 'node:path'
import {
  buildGraph,
  createEmptyGraph,
  layoutArchitecture,
  layoutSystem,
} from '../packages/core/dist/index.js'

/** Liang-Barsky: does the segment pass through the inside of the box? */
function crossesBox([x1, y1], [x2, y2], box) {
  const inset = 1
  const [left, right] = [box.x + inset, box.x + box.w - inset]
  const [top, bottom] = [box.y + inset, box.y + box.h - inset]
  let [enter, leave] = [0, 1]
  const [dx, dy] = [x2 - x1, y2 - y1]
  for (const [p, q] of [
    [-dx, x1 - left],
    [dx, right - x1],
    [-dy, y1 - top],
    [dy, bottom - y1],
  ]) {
    if (p === 0) {
      if (q < 0) return false
    } else {
      const t = q / p
      if (p < 0) enter = Math.max(enter, t)
      else leave = Math.min(leave, t)
    }
  }
  return enter < leave
}

export async function checkLayout(graph, name) {
  const problems = []
  const layout = await layoutArchitecture(graph)
  const system = await layoutSystem(graph)
  for (const view of [...(layout?.views ?? []), ...(system?.views ?? [])]) {
    const where = `${name} (${view.tests === undefined ? 'system' : `tests ${view.tests}`}, ${view.dir})`
    const ends = new Set()
    const pairs = new Set()
    for (const { from, to, points } of view.routes) {
      if (points.length < 2) problems.push(`${where}: ${from} -> ${to} has no route`)
      if (view.labels) {
        if (pairs.has(`${from}>${to}`)) problems.push(`${where}: two arrows ${from} -> ${to}`)
        pairs.add(`${from}>${to}`)
      }
      for (const [index, point] of points.entries()) {
        const next = points[index + 1]
        if (!next) continue
        for (const [id, box] of Object.entries(view.boxes))
          if (id !== from && id !== to && crossesBox(point, next, box))
            problems.push(`${where}: ${from} -> ${to} crosses ${id}`)
      }
      for (const [kind, point] of [
        ['start', points[0]],
        ['end', points.at(-1)],
      ]) {
        if (!point) continue
        const key = `${point[0].toFixed(1)},${point[1].toFixed(1)}`
        if (ends.has(key)) problems.push(`${where}: two arrows share ${kind} point ${key}`)
        ends.add(key)
      }
    }
    if (view.labels) problems.push(...checkLabels(view, where))
  }
  return problems
}

/** System views only: a label never sits on a box or another label, and no other arrow runs through it. */
export function checkLabels(view, where) {
  const problems = []
  const rects = view.labels.map((rect) => ({
    ...rect,
    x: rect.x + 1,
    y: rect.y + 1,
    w: rect.w - 2,
    h: rect.h - 2,
  }))
  rects.forEach((rect, at) => {
    const own = view.routes[at]
    for (const [id, box] of Object.entries(view.boxes))
      if (
        rect.x < box.x + box.w &&
        box.x < rect.x + rect.w &&
        rect.y < box.y + box.h &&
        box.y < rect.y + rect.h
      )
        problems.push(`${where}: label of ${own.from} -> ${own.to} sits on ${id}`)
    rects.slice(at + 1).forEach((other, offset) => {
      if (
        rect.x < other.x + other.w &&
        other.x < rect.x + rect.w &&
        rect.y < other.y + other.h &&
        other.y < rect.y + rect.h
      )
        problems.push(`${where}: labels ${at} and ${at + 1 + offset} overlap`)
    })
    view.routes.forEach(({ from, to, points }, index) => {
      if (index === at) return
      for (let step = 1; step < points.length; step++) {
        const [a, b] = [points[step - 1], points[step]]
        if (
          Math.min(a[0], b[0]) < rect.x + rect.w &&
          Math.max(a[0], b[0]) > rect.x &&
          Math.min(a[1], b[1]) < rect.y + rect.h &&
          Math.max(a[1], b[1]) > rect.y
        )
          problems.push(
            `${where}: ${from} -> ${to} runs through the label of ${own.from} -> ${own.to}`,
          )
      }
    })
  })
  return problems
}

/** A dense graph with cycles and back edges, built from a fixed seed. */
export function denseGraph() {
  const graph = createEmptyGraph({ name: 'dense', root: '.' })
  const folders = ['api', 'core', 'db', 'ui', 'jobs']
  const moduleIds = folders.flatMap((folder) =>
    ['', 'a', 'b', 'c'].map((sub) => (sub ? `${folder}/${sub}` : folder)),
  )
  for (const id of moduleIds) {
    graph.modules.push({ id, path: id, fileCount: 2, lines: 20 })
    for (const file of ['x', 'y'])
      graph.files.push({
        id: `${id}/${file}.ts`,
        path: `${id}/${file}.ts`,
        language: 'typescript',
        lines: 10,
        moduleId: id,
      })
  }
  let seed = 7
  const next = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }
  for (let i = 0; i < 70; i++)
    graph.imports.push({
      from: `${moduleIds[next(moduleIds.length)]}/x.ts`,
      to: `${moduleIds[next(moduleIds.length)]}/y.ts`,
      kind: 'static',
    })
  return graph
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let problems = await checkLayout(denseGraph(), 'dense')
  for (const dir of process.argv.slice(2))
    problems = problems.concat(await checkLayout(await buildGraph(path.resolve(dir)), dir))
  for (const problem of problems.slice(0, 30)) console.log(problem)
  console.log(problems.length ? `${problems.length} problems` : 'no arrow crosses a box')
  process.exit(problems.length ? 1 : 0)
}

/** Twelve parts and many arrows, including two arrows between the same pair, from a fixed seed. */
export function denseSystem() {
  const graph = createEmptyGraph({ name: 'dense-system', root: '.' })
  const kinds = [
    'client',
    'web',
    'service',
    'service',
    'worker',
    'worker',
    'database',
    'cache',
    'queue',
    'storage',
    'external',
    'external',
  ]
  graph.system.parts = kinds.map((kind, index) => ({
    id: `p${index}`,
    name: `${kind}-${index}`,
    kind,
    tech: 'Tech',
    evidence: [{ file: 'x', line: 1, note: 'x' }],
  }))
  let seed = 11
  const next = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }
  for (let index = 0; index < 22; index++) {
    const from = next(8)
    const to = 4 + next(8)
    if (from === to) continue
    graph.system.links.push({
      from: `p${from}`,
      to: `p${to}`,
      label: index % 3 === 0 ? 'WebSocket' : 'HTTP',
      certainty: index % 4 === 0 ? 'likely' : 'found',
      evidence: [{ file: 'x', line: 1, note: 'x' }],
    })
  }
  return graph
}
