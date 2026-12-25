import type { AnalysisGraph } from '../graph/types.js'

const MAX_DEPTH = 5
const MAX_FILES = 80
const MAX_CHILDREN = 12

/** `f` file, `a` already listed above, `m` imports left out, `c` children. Short keys keep the report small. */
export interface TreeNode {
  f: string
  a?: 1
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
    for (const target of targets) {
      if (placed.has(target)) {
        if (children.length < MAX_CHILDREN) children.push({ f: target, a: 1 })
        else left++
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
    if (left) node.m = left
    return node
  }
  const tree = visit(entryFile, 1)
  return { tree, reached: placed.size - 1 }
}
