import path from 'node:path'
import type { Node } from 'web-tree-sitter'
import { emptyAnalysis, type LanguageSupport } from './types.js'

export const cpp: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    for (const node of tree.rootNode.descendantsOfType('preproc_include')) {
      const target = node?.childForFieldName('path')
      if (!target) continue
      const system = target.type === 'system_lib_string'
      result.imports.push({
        specifier: `${system ? '<' : '"'}${target.text.slice(1, -1)}`,
        kind: 'static',
      })
    }

    const walk = (nodes: Array<Node | null>) => {
      for (const node of nodes) {
        if (!node) continue
        if (node.type === 'namespace_definition')
          walk(node.childForFieldName('body')?.namedChildren ?? [])
        else if (node.type === 'function_definition') {
          const name = declaredName(node.childForFieldName('declarator'))
          const isStatic = node.namedChildren.some(
            (child) => child?.type === 'storage_class_specifier' && child.text === 'static',
          )
          if (name)
            result.functions.push({
              id: `${fileId}#${name}`,
              fileId,
              name,
              exported: !isStatic,
              kind: name.includes('::') ? 'method' : 'function',
            })
        } else if (node.type === 'class_specifier' || node.type === 'struct_specifier') {
          const name = node.childForFieldName('name')?.text
          const members = node.childForFieldName('body')?.namedChildren ?? []
          if (name && members.length > 0)
            result.classes.push({
              id: `${fileId}#${name}`,
              fileId,
              name,
              exported: true,
              methods: members
                .map((member) =>
                  member?.type === 'function_definition' || member?.type === 'field_declaration'
                    ? declaredName(member.childForFieldName('declarator'))
                    : null,
                )
                .filter((method): method is string => !!method),
            })
        }
      }
    }
    walk(tree.rootNode.namedChildren)
    return result
  },

  createResolver(files) {
    const fileIds = new Set(files.map((file) => file.id))
    return (from, raw) => {
      const target = raw.specifier.slice(1)
      const candidates: string[] = []
      if (raw.specifier.startsWith('"'))
        candidates.push(path.posix.join(path.posix.dirname(from), target))
      // shortcut: include folders are guessed (root, include/, src/ and include/ next to any parent), not read from CMake.
      for (const root of ['', 'include', 'src']) candidates.push(path.posix.join(root, target))
      for (let dir = path.posix.dirname(from); dir !== '.'; dir = path.posix.dirname(dir))
        candidates.push(path.posix.join(dir, 'include', target))
      const found = candidates.find((candidate) => fileIds.has(candidate))
      return found ? [found] : []
    }
  },
}

function declaredName(node: Node | null): string | null {
  if (!node) return null
  if (node.type === 'function_declarator') return declaredName(node.childForFieldName('declarator'))
  if (node.type === 'pointer_declarator' || node.type === 'reference_declarator')
    return declaredName(node.namedChildren.at(-1) ?? null)
  return ['identifier', 'field_identifier', 'qualified_identifier'].includes(node.type)
    ? node.text
    : null
}
