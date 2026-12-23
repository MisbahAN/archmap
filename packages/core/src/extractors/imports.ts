import type { Node, Tree } from 'web-tree-sitter'
import type { ImportEdge } from '../graph/types.js'

export interface RawImport {
  specifier: string
  kind: ImportEdge['kind']
  /** Names pulled in by `from x import a, b`, which may be submodules of `x`. */
  names?: string[]
}

/** Works for the TypeScript, TSX and JavaScript grammars, which share these node names. */
export function extractRawImports(tree: Tree): RawImport[] {
  const found: RawImport[] = []
  const nodes = tree.rootNode.descendantsOfType([
    'import_statement',
    'export_statement',
    'call_expression',
  ])

  for (const node of nodes) {
    if (!node) continue
    const raw = readImport(node)
    if (raw) found.push(raw)
  }
  return found
}

function readImport(node: Node): RawImport | null {
  if (node.type === 'call_expression') return readCall(node)

  const source = node.childForFieldName('source')
  const specifier = source ? stringValue(source) : null
  if (specifier === null) return null // plain `export const`, or a non-literal source

  const isTypeOnly = node.children.some((child) => child?.type === 'type')
  if (isTypeOnly) return { specifier, kind: 'type' }
  const hasBindings =
    node.type === 'export_statement' || node.children.some((c) => c?.type === 'import_clause')
  return { specifier, kind: hasBindings ? 'static' : 'side-effect' }
}

function readCall(node: Node): RawImport | null {
  const callee = node.childForFieldName('function')
  if (!callee) return null
  const isDynamic = callee.type === 'import'
  if (!isDynamic && !(callee.type === 'identifier' && callee.text === 'require')) return null

  const first = node.childForFieldName('arguments')?.namedChildren[0]
  const specifier = first ? stringValue(first) : null
  // A template string or a variable is a dynamic path we cannot resolve.
  if (specifier === null) return null
  return { specifier, kind: isDynamic ? 'dynamic' : 'require' }
}

function stringValue(node: Node): string | null {
  if (node.type !== 'string') return null
  return node.text.slice(1, -1)
}
