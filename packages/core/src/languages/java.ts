import path from 'node:path'
import type { Node, Tree } from 'web-tree-sitter'
import type { ClassNode, HttpMethod, ModelField, ModelNode, RouteNode } from '../graph/types.js'
import { emptyAnalysis, type LanguageSupport } from './types.js'

const TYPE_NODES = [
  'class_declaration',
  'interface_declaration',
  'record_declaration',
  'enum_declaration',
]
const MAPPINGS: Record<string, HttpMethod | undefined> = {
  GetMapping: 'GET',
  PostMapping: 'POST',
  PutMapping: 'PUT',
  PatchMapping: 'PATCH',
  DeleteMapping: 'DELETE',
}
const AUTH_ANNOTATIONS = new Set(['PreAuthorize', 'PostAuthorize', 'Secured', 'RolesAllowed'])
const RELATIONS = new Set(['ManyToOne', 'OneToMany', 'OneToOne', 'ManyToMany'])

export const java: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    const root = tree.rootNode
    const pkg = root.namedChildren.find((node) => node?.type === 'package_declaration')
      ?.namedChildren[0]?.text
    if (pkg) result.namespaces.push(pkg)

    for (const node of root.descendantsOfType('import_declaration')) {
      const name = node?.namedChildren.find(
        (child) => child?.type === 'scoped_identifier' || child?.type === 'identifier',
      )?.text
      if (!name) continue
      const wildcard = node?.children.some((child) => child?.type === 'asterisk')
      result.imports.push({ specifier: wildcard ? `${name}.*` : name, kind: 'static' })
    }

    for (const node of root.namedChildren) {
      if (!node || !TYPE_NODES.includes(node.type)) continue
      const name = node.childForFieldName('name')?.text
      if (!name) continue
      const methods = (node.childForFieldName('body')?.namedChildren ?? [])
        .filter((member) => member?.type === 'method_declaration')
        .map((member) => member?.childForFieldName('name')?.text ?? '')
      const klass: ClassNode = {
        id: `${fileId}#${name}`,
        fileId,
        name,
        exported: modifiersOf(node).text.includes('public'),
        methods,
      }
      result.classes.push(klass)
    }
    result.routes = extractRoutes(fileId, tree)
    Object.assign(result, extractEntities(fileId, tree))
    return result
  },

  createResolver(files) {
    const qualifiedToFile = new Map<string, string>()
    const packageToFiles = new Map<string, string[]>()
    for (const { id, namespaces } of files) {
      const pkg = namespaces[0] ?? ''
      qualifiedToFile.set(
        pkg ? `${pkg}.${path.posix.basename(id, '.java')}` : path.posix.basename(id, '.java'),
        id,
      )
      packageToFiles.set(pkg, [...(packageToFiles.get(pkg) ?? []), id])
    }
    // shortcut: classes used from the same package without an import are not linked; they sit in one folder anyway.
    return (_from, raw) => {
      if (raw.specifier.endsWith('.*')) return packageToFiles.get(raw.specifier.slice(0, -2)) ?? []
      // `import static a.B.member` names a member, so try the name with its last segment removed too.
      const direct =
        qualifiedToFile.get(raw.specifier) ??
        qualifiedToFile.get(raw.specifier.replace(/\.\w+$/, ''))
      return direct ? [direct] : []
    }
  },
}

interface Annotation {
  name: string
  node: Node
}

function modifiersOf(node: Node): { text: string; annotations: Annotation[] } {
  const modifiers = node.namedChildren.find((child) => child?.type === 'modifiers')
  const annotations = (modifiers?.namedChildren ?? [])
    .filter(
      (child): child is Node => child?.type === 'annotation' || child?.type === 'marker_annotation',
    )
    .map((child) => ({ name: child.childForFieldName('name')?.text ?? '', node: child }))
  return { text: modifiers?.text ?? '', annotations }
}

function stringsIn(node: Node | null | undefined): string[] {
  return (node?.descendantsOfType('string_literal') ?? []).map(
    (literal) => literal?.text.slice(1, -1) ?? '',
  )
}

/** Reads the value of `key`, or of the single unnamed argument, as a list of strings. */
function argStrings(annotation: Annotation, keys: string[]): string[] {
  const args = annotation.node.childForFieldName('arguments')
  if (!args) return []
  for (const pair of args.namedChildren) {
    if (pair?.type === 'element_value_pair') {
      if (keys.includes(pair.childForFieldName('key')?.text ?? ''))
        return stringsIn(pair.childForFieldName('value'))
    } else if (pair?.type !== 'comment') {
      return stringsIn(pair)
    }
  }
  return []
}

function flag(annotation: Annotation | undefined, key: string): string | undefined {
  const args = annotation?.node.childForFieldName('arguments')
  for (const pair of args?.namedChildren ?? [])
    if (pair?.type === 'element_value_pair' && pair.childForFieldName('key')?.text === key)
      return pair.childForFieldName('value')?.text
  return undefined
}

function joinPath(prefix: string, suffix: string): string {
  const joined = `/${prefix}/${suffix}`.replace(/\/+/g, '/').replace(/\{(\w+)(?::[^}]*)?\}/g, ':$1')
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined
}

function extractRoutes(fileId: string, tree: Tree): RouteNode[] {
  const routes: RouteNode[] = []
  for (const klass of tree.rootNode.descendantsOfType('class_declaration')) {
    const header = klass ? modifiersOf(klass) : null
    if (
      !klass ||
      !header?.annotations.some((a) => a.name === 'RestController' || a.name === 'Controller')
    )
      continue
    const base = header.annotations.find((a) => a.name === 'RequestMapping')
    const prefix = base ? (argStrings(base, ['value', 'path'])[0] ?? '') : ''
    const classAuth = header.annotations.find((a) => AUTH_ANNOTATIONS.has(a.name))

    for (const method of klass.childForFieldName('body')?.namedChildren ?? []) {
      if (method?.type !== 'method_declaration') continue
      const { annotations } = modifiersOf(method)
      const mapping = annotations.find((a) => a.name in MAPPINGS || a.name === 'RequestMapping')
      if (!mapping) continue
      const verbs: HttpMethod[] = MAPPINGS[mapping.name]
        ? [MAPPINGS[mapping.name] as HttpMethod]
        : [...(flag(mapping, 'method')?.matchAll(/RequestMethod\.(\w+)/g) ?? [])].map(
            (m) => (m[1] ?? 'GET') as HttpMethod,
          )
      const paths = argStrings(mapping, ['value', 'path'])
      const handler = method.childForFieldName('name')?.text ?? ''
      const authAnnotation = annotations.find((a) => AUTH_ANNOTATIONS.has(a.name)) ?? classAuth
      const auth = authAnnotation
        ? `@${authAnnotation.name} ${stringsIn(authAnnotation.node)[0] ?? ''}`.trim()
        : undefined
      const validated = method
        .childForFieldName('parameters')
        ?.descendantsOfType(['annotation', 'marker_annotation'])
        .some((a) => /^Valid(ated)?$/.test(a?.childForFieldName('name')?.text ?? ''))
      for (const verb of verbs.length > 0 ? verbs : (['ALL'] as HttpMethod[])) {
        for (const suffix of paths.length > 0 ? paths : ['']) {
          const routePath = joinPath(prefix, suffix)
          routes.push({
            id: `${fileId}#${verb} ${routePath}`,
            fileId,
            method: verb,
            path: routePath,
            handler,
            handlerId: `${fileId}#${klass.childForFieldName('name')?.text}`,
            framework: 'spring',
            ...(auth ? { auth } : {}),
            ...(validated ? { validation: 'Bean Validation (@Valid)' } : {}),
          })
        }
      }
    }
  }
  return routes
}

function extractEntities(
  fileId: string,
  tree: Tree,
): { models: ModelNode[]; superclasses: ModelNode[] } {
  const models: ModelNode[] = []
  const superclasses: ModelNode[] = []
  for (const klass of tree.rootNode.descendantsOfType('class_declaration')) {
    const header = klass ? modifiersOf(klass) : null
    const name = klass?.childForFieldName('name')?.text
    const mappedSuperclass = header?.annotations.some((a) => a.name === 'MappedSuperclass')
    if (
      !klass ||
      !name ||
      !header ||
      !(mappedSuperclass || header.annotations.some((a) => a.name === 'Entity'))
    )
      continue
    const table = header.annotations.find((a) => a.name === 'Table')
    const tableName = table ? argStrings(table, ['name'])[0] : undefined

    const fields: ModelField[] = []
    for (const field of klass.childForFieldName('body')?.namedChildren ?? []) {
      if (field?.type !== 'field_declaration') continue
      const { annotations } = modifiersOf(field)
      if (annotations.some((a) => a.name === 'Transient')) continue
      const type = field.childForFieldName('type')?.text ?? 'unknown'
      const fieldName = field
        .descendantsOfType('variable_declarator')[0]
        ?.childForFieldName('name')?.text
      if (!fieldName) continue
      const column = annotations.find((a) => a.name === 'Column')
      const relation = annotations.find((a) => RELATIONS.has(a.name))
      const primaryKey = annotations.some((a) => a.name === 'Id' || a.name === 'EmbeddedId')
      const notNull = flag(column, 'nullable') === 'false' || flag(relation, 'optional') === 'false'
      const target = relation ? (/<\s*(\w+)\s*>/.exec(type)?.[1] ?? type) : undefined
      fields.push({
        name: fieldName,
        type,
        optional: !primaryKey && !notNull,
        ...(primaryKey ? { primaryKey } : {}),
        ...(flag(column, 'unique') === 'true' ? { unique: true } : {}),
        ...(target ? { references: target } : {}),
      })
    }
    const parent = klass.childForFieldName('superclass')?.namedChildren[0]?.text
    const node: ModelNode = {
      id: `${fileId}#${name}`,
      fileId,
      name,
      orm: 'jpa',
      ...(tableName ? { table: tableName } : {}),
      ...(parent ? { extends: parent.replace(/<.*$/s, '') } : {}),
      fields,
    }
    ;(mappedSuperclass ? superclasses : models).push(node)
  }
  return { models, superclasses }
}
