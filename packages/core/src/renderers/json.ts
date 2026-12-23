import type { AnalysisGraph } from '../graph/types.js'

/** Object keys are sorted so the same graph always gives the same bytes. Arrays keep their order. */
export function renderJson(graph: AnalysisGraph): string {
  return `${JSON.stringify(sortKeys(graph), null, 2)}\n`
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, child]) => [key, sortKeys(child)]),
    )
  }
  return value
}
