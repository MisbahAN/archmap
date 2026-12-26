import type { Node, Tree } from 'web-tree-sitter'

/** One thing a file really does: loads a library, calls something, or hands a text value to code. */
export interface Use {
  kind: 'import' | 'call' | 'string'
  /** The library name, the callee with its first text argument, or the string literal as written. */
  text: string
  line: number
}

const COMMENTS = new Set(['comment', 'line_comment', 'block_comment'])
// Regex literals hold names as patterns, never as something the code connects to.
const SKIPPED = new Set(['regex', 'regex_pattern'])
const STRINGS = new Set([
  'string',
  'string_literal',
  'interpreted_string_literal',
  'raw_string_literal',
  'verbatim_string_literal',
  'interpolated_string_expression',
  'template_string',
])
// A string only counts when it is handed to a call, assigned, or set as a field. One inside a list or a bare statement is only text.
const HANDED_TO = new Set([
  'arguments',
  'argument_list',
  'argument',
  'keyword_argument',
  'named_argument',
  'assignment',
  'assignment_expression',
  'variable_declarator',
  'equals_value_clause',
  'init_declarator',
  'let_declaration',
  'short_var_declaration',
  'var_spec',
  'const_spec',
  'public_field_definition',
])
// A field in an object or struct literal counts when the literal itself is handed on, not when it is only a default in a table.
const FIELDS = new Set([
  'pair',
  'keyed_element',
  'property_assignment',
  'field_initializer',
  'element_value_pair',
])
const SEE_THROUGH = new Set([
  'expression_list',
  'literal_element',
  'parenthesized_expression',
  'composite_literal',
  'unary_expression',
])
const CALLS = new Set([
  'call_expression',
  'call',
  'new_expression',
  'invocation_expression',
  'object_creation_expression',
  'method_invocation',
])

function firstString(args: Node | null): string | undefined {
  const first = args?.namedChildren.find((child) => child && !COMMENTS.has(child.type))
  const value = first?.type === 'argument' ? first.namedChildren[0] : first
  return value && STRINGS.has(value.type) ? value.text : undefined
}

function importOf(node: Node): string[] {
  switch (node.type) {
    case 'import_statement': {
      const source = node.childForFieldName('source')
      if (source) {
        // `import type` loads nothing when the program runs.
        if (node.children.some((child) => child?.type === 'type')) return []
        return [source.text.slice(1, -1)]
      }
      // Python: `import a, b as c`
      return node.namedChildren.flatMap((child) => {
        const name = child?.type === 'aliased_import' ? child.childForFieldName('name') : child
        return name?.type === 'dotted_name' ? [name.text] : []
      })
    }
    case 'import_from_statement':
      return [node.childForFieldName('module_name')?.text ?? '']
    case 'import_spec':
      return [node.childForFieldName('path')?.text.slice(1, -1) ?? '']
    case 'import_declaration': // Java; Go's wraps import_spec nodes, which are read on their own
      return node.namedChildren.some(
        (child) => child?.type === 'import_spec' || child?.type === 'import_spec_list',
      )
        ? []
        : [node.text.replace(/^import\s+(static\s+)?/, '').replace(/;\s*$/, '')]
    case 'using_directive':
      return [
        node.text
          .replace(/^(global\s+)?using\s+(static\s+)?/, '')
          .replace(/;\s*$/, '')
          .replace(/^\w+\s*=\s*/, ''),
      ]
    case 'use_declaration':
      return [node.childForFieldName('argument')?.text ?? '']
    case 'preproc_include':
      return [node.childForFieldName('path')?.text.replace(/^["<]|[">]$/g, '') ?? '']
    default:
      return []
  }
}

function isHandedOn(node: Node, inLiteral = false): boolean {
  let parent = node.parent
  while (parent && (SEE_THROUGH.has(parent.type) || parent.type === 'literal_value')) {
    // A Go list or map of values is data. A struct's own fields are handed on with the struct.
    const type =
      parent.type === 'literal_value' ? parent.parent?.childForFieldName('type')?.type : ''
    if (type && /^(slice|array|map)_type$/.test(type)) return false
    inLiteral ||= parent.type === 'literal_value'
    parent = parent.parent
  }
  if (!parent) return false
  if (FIELDS.has(parent.type)) return parent.parent ? isHandedOn(parent.parent, true) : false
  // A bare returned string is a message or a template. A returned struct or object is handed on.
  if (parent.type === 'return_statement') return inLiteral
  return HANDED_TO.has(parent.type)
}

/** Reads what a source file does from its syntax tree, so comments, regexes and plain lists of names prove nothing. */
export function usesOf(tree: Tree): Use[] {
  const uses: Use[] = []
  const walk = (node: Node) => {
    if (COMMENTS.has(node.type) || SKIPPED.has(node.type)) return
    const line = node.startPosition.row + 1
    for (const specifier of importOf(node))
      if (specifier) uses.push({ kind: 'import', text: specifier, line })
    if (CALLS.has(node.type)) {
      const callee =
        node.childForFieldName('function') ??
        node.childForFieldName('type') ??
        node.childForFieldName('name') ??
        node.childForFieldName('method')
      const args = node.childForFieldName('arguments')
      if (callee) {
        const target =
          node.childForFieldName('object') && node.type === 'method_invocation'
            ? `${node.childForFieldName('object')?.text}.${callee.text}`
            : callee.text
        // A long chain keeps only its last member, so the text never starts mid-name.
        const text = target.length > 80 ? target.slice(target.lastIndexOf('.')) : target
        if (['require', 'require_relative'].includes(text) && args) {
          const module = firstString(args)
          if (module) uses.push({ kind: 'import', text: module.slice(1, -1), line })
        }
        uses.push({ kind: 'call', text: `${text}(${firstString(args) ?? ''})`, line })
      }
    }
    if (STRINGS.has(node.type)) {
      if (isHandedOn(node)) uses.push({ kind: 'string', text: node.text, line })
      return
    }
    for (const child of node.children) if (child) walk(child)
  }
  walk(tree.rootNode)
  return uses
}
