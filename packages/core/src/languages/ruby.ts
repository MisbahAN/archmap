import path from 'node:path'
import type { Node } from 'web-tree-sitter'
import { emptyAnalysis, type LanguageSupport } from './types.js'

export const ruby: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    for (const node of tree.rootNode.descendantsOfType('call')) {
      const method = node?.childForFieldName('method')?.text
      if (method !== 'require' && method !== 'require_relative') continue
      const target = node
        ?.childForFieldName('arguments')
        ?.descendantsOfType('string_content')[0]?.text
      if (target)
        result.imports.push({
          specifier: method === 'require_relative' ? `./${target}` : target,
          kind: 'static',
        })
    }

    const walk = (nodes: Array<Node | null>, topLevel: boolean) => {
      for (const node of nodes) {
        if (!node) continue
        const name = node.childForFieldName('name')?.text
        if (node.type === 'method' && name && topLevel)
          result.functions.push({
            id: `${fileId}#${name}`,
            fileId,
            name,
            exported: true,
            kind: 'function',
          })
        else if (node.type === 'class' || node.type === 'module') {
          const body = node.childForFieldName('body')?.namedChildren ?? []
          if (name)
            result.classes.push({
              id: `${fileId}#${name}`,
              fileId,
              name,
              exported: true,
              methods: body
                .filter(
                  (member) => member?.type === 'method' || member?.type === 'singleton_method',
                )
                .map((member) => member?.childForFieldName('name')?.text ?? ''),
            })
          walk(body, false)
        }
      }
    }
    walk(tree.rootNode.namedChildren, true)
    return result
  },

  createResolver(files) {
    const fileIds = new Set(files.map((file) => file.id))
    // shortcut: Rails autoloading and gem paths are not followed; only require and require_relative.
    const roots = ['', 'lib', 'app', 'src']
    return (from, raw) => {
      const withExtension = raw.specifier.endsWith('.rb') ? raw.specifier : `${raw.specifier}.rb`
      const candidates =
        raw.specifier.startsWith('./') || raw.specifier.startsWith('../')
          ? [path.posix.join(path.posix.dirname(from), withExtension)]
          : roots.map((root) => path.posix.join(root, withExtension))
      const found = candidates.find((candidate) => fileIds.has(candidate))
      return found ? [found] : []
    }
  },
}
