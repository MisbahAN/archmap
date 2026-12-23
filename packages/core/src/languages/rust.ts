import path from 'node:path'
import type { Node } from 'web-tree-sitter'
import type { ClassNode } from '../graph/types.js'
import { emptyAnalysis, type LanguageSupport } from './types.js'

const ROOT_FILES = new Set(['lib.rs', 'main.rs', 'mod.rs'])

export const rust: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    for (const node of tree.rootNode.descendantsOfType('use_declaration')) {
      const argument = node?.childForFieldName('argument')
      if (argument)
        for (const specifier of flatten(argument, ''))
          result.imports.push({ specifier, kind: 'static' })
    }
    for (const node of tree.rootNode.descendantsOfType('mod_item')) {
      const name = node?.childForFieldName('name')?.text
      // `mod x { ... }` is inline; only `mod x;` points at another file.
      if (name && !node?.childForFieldName('body'))
        result.imports.push({ specifier: `self::${name}`, kind: 'static' })
    }

    const nameToClass = new Map<string, ClassNode>()
    for (const node of tree.rootNode.descendantsOfType([
      'struct_item',
      'enum_item',
      'trait_item',
    ])) {
      const name = node?.childForFieldName('name')?.text
      if (name)
        nameToClass.set(name, {
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: isPublic(node),
          methods: [],
        })
    }
    for (const impl of tree.rootNode.descendantsOfType('impl_item')) {
      const target = nameToClass.get(impl?.childForFieldName('type')?.text ?? '')
      for (const fn of impl?.childForFieldName('body')?.namedChildren ?? [])
        if (fn?.type === 'function_item')
          target?.methods.push(fn.childForFieldName('name')?.text ?? '')
    }
    result.classes = [...nameToClass.values()]
    for (const node of tree.rootNode.namedChildren) {
      const name = node.type === 'function_item' ? node.childForFieldName('name')?.text : undefined
      if (name)
        result.functions.push({
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: isPublic(node),
          kind: 'function',
        })
    }
    return result
  },

  createResolver(files) {
    const fileIds = new Set(files.map((file) => file.id))
    const crateRoots = files
      .map((file) => file.id)
      .filter((id) => /(^|\/)src\/(lib|main)\.rs$/.test(id))
    const crateToDir = new Map(crateRoots.map((id) => [crateName(id), path.posix.dirname(id)]))
    const moduleDirOf = (id: string) =>
      ROOT_FILES.has(path.posix.basename(id))
        ? path.posix.dirname(id)
        : path.posix.join(path.posix.dirname(id), path.posix.basename(id, '.rs'))
    const parentDirOf = (id: string) =>
      path.posix.basename(id) === 'mod.rs'
        ? path.posix.dirname(path.posix.dirname(id))
        : ROOT_FILES.has(path.posix.basename(id))
          ? path.posix.dirname(id)
          : path.posix.dirname(id)
    const find = (dir: string, segments: string[]): string | null => {
      // Longest prefix first: `a::b::Item` is a file `a/b.rs` and `Item` lives inside it.
      for (let length = segments.length; length > 0; length--) {
        const base = path.posix.join(dir, ...segments.slice(0, length))
        for (const candidate of [`${base}.rs`, `${base}/mod.rs`])
          if (fileIds.has(candidate)) return candidate
      }
      return null
    }
    // shortcut: workspace crates are matched by folder name, not by the name in Cargo.toml.
    return (from, raw) => {
      const [first = '', ...rest] = raw.specifier.split('::')
      let dir: string | undefined
      let segments = rest
      if (first === 'self') dir = moduleDirOf(from)
      else if (first === 'super') {
        dir = parentDirOf(from)
        while (segments[0] === 'super') {
          dir = path.posix.dirname(dir)
          segments = segments.slice(1)
        }
      } else if (first === 'crate')
        dir = crateToDir.get(
          crateName(
            crateRoots.find(
              (id) =>
                from.startsWith(`${path.posix.dirname(path.posix.dirname(id))}/`) ||
                path.posix.dirname(id) === path.posix.dirname(from),
            ) ?? '',
          ),
        )
      else dir = crateToDir.get(first)
      const found = dir === undefined ? null : find(dir, segments)
      return found ? [found] : []
    }
  },
}

const isPublic = (node: Node) =>
  node.namedChildren.some((child) => child?.type === 'visibility_modifier')

const crateName = (rootFile: string) =>
  path.posix.basename(path.posix.dirname(path.posix.dirname(rootFile))).replaceAll('-', '_')

/** Expands `a::{b, c::D}` into `a::b` and `a::c::D`. */
function flatten(node: Node, prefix: string): string[] {
  const join = (name: string) => (prefix ? `${prefix}::${name}` : name)
  if (node.type === 'scoped_use_list') {
    const base = join(node.childForFieldName('path')?.text ?? '')
    return (node.childForFieldName('list')?.namedChildren ?? []).flatMap((child) =>
      child ? flatten(child, base) : [],
    )
  }
  if (node.type === 'use_as_clause') return flatten(node.childForFieldName('path') ?? node, prefix)
  if (node.type === 'use_wildcard') return [join(node.namedChildren[0]?.text ?? '')]
  if (node.type === 'self') return [prefix]
  return [join(node.text)]
}
