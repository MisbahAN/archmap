import type { AnalysisGraph } from '../graph/types.js'

const MAX_DEPTH = 5
const MAX_FILES = 80
const MAX_CHILDREN = 12

/** `f` file, `r` imports already listed elsewhere, `m` imports left out, `c` children. Short keys keep the report small. */
export interface TreeNode {
  f: string
  r?: number
  m?: number
  c?: TreeNode[]
}

/** Follows real import edges from the entry file, depth first. A file that appears twice is expanded once. */
export function importTree(
  graph: AnalysisGraph,
  entryFile: string,
): { tree: TreeNode; reached: number } {
  const fileToImports = new Map<string, string[]>()
  for (const edge of graph.imports) {
    if (edge.kind === 'type') continue
    fileToImports.set(edge.from, [...(fileToImports.get(edge.from) ?? []), edge.to])
  }
  const placed = new Set([entryFile])

  const visit = (file: string, depth: number): TreeNode => {
    const targets = [...new Set(fileToImports.get(file) ?? [])].sort()
    const node: TreeNode = { f: file }
    const children: TreeNode[] = []
    let left = 0
    let repeats = 0
    for (const target of targets) {
      if (placed.has(target)) {
        repeats++
      } else if (
        depth >= MAX_DEPTH ||
        placed.size >= MAX_FILES ||
        children.length >= MAX_CHILDREN
      ) {
        left++
      } else {
        placed.add(target)
        children.push(visit(target, depth + 1))
      }
    }
    if (children.length) node.c = children
    if (repeats) node.r = repeats
    if (left) node.m = left
    return node
  }
  const tree = visit(entryFile, 1)
  return { tree, reached: placed.size - 1 }
}
