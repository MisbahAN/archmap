import type { Node, Tree } from 'web-tree-sitter'
import type { ClassNode, FunctionNode } from '../graph/types.js'

/** Top-level functions, arrow functions assigned to a name, and classes of a TS or JS file. */
export function extractDeclarations(
  fileId: string,
  tree: Tree,
): { functions: FunctionNode[]; classes: ClassNode[] } {
  const functions: FunctionNode[] = []
  const classes: ClassNode[] = []
  const exportedNames = namesInExportClauses(tree)

  const add = (node: Node, exported: boolean) => {
    if (node.type === 'function_declaration' || node.type === 'generator_function_declaration') {
      const name = node.childForFieldName('name')?.text
      if (name)
        functions.push({
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: exported || exportedNames.has(name),
          kind: 'function',
        })
    } else if (node.type === 'class_declaration') {
      const name = node.childForFieldName('name')?.text
      const methods = (node.childForFieldName('body')?.namedChildren ?? [])
        .filter((member) => member?.type === 'method_definition')
        .map((member) => member?.childForFieldName('name')?.text ?? '')
        .filter(Boolean)
      if (name)
        classes.push({
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: exported || exportedNames.has(name),
          methods,
        })
    } else if (node.type === 'lexical_declaration' || node.type === 'variable_declaration') {
      for (const declarator of node.namedChildren) {
        const value = declarator?.childForFieldName('value')
        const name = declarator?.childForFieldName('name')?.text
        if (name && (value?.type === 'arrow_function' || value?.type === 'function_expression')) {
          functions.push({
            id: `${fileId}#${name}`,
            fileId,
            name,
            exported: exported || exportedNames.has(name),
            kind: value.type === 'arrow_function' ? 'arrow' : 'function',
          })
        }
      }
    }
  }

  for (const node of tree.rootNode.namedChildren) {
    if (node.type === 'export_statement') {
      const declaration = node.childForFieldName('declaration')
      if (declaration) add(declaration, true)
    } else {
      add(node, false)
    }
  }
  return { functions, classes }
}

function namesInExportClauses(tree: Tree): Set<string> {
  const names = new Set<string>()
  for (const node of tree.rootNode.namedChildren) {
    // `export { a } from './x'` re-exports a name that is not declared here.
    if (node.type !== 'export_statement' || node.childForFieldName('source')) continue
    for (const specifier of node.descendantsOfType('export_specifier')) {
      const name = specifier?.childForFieldName('name')?.text
      if (name) names.add(name)
    }
  }
  return names
}
