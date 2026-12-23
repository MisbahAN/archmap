import path from 'node:path'
import type { Node, Tree } from 'web-tree-sitter'
import type { RawImport } from '../extractors/imports.js'
import type { ClassNode, HttpMethod, ModelField, ModelNode, RouteNode } from '../graph/types.js'
import { emptyAnalysis, type LanguageSupport } from './types.js'

const GIN_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD', 'Any'])
const AUTH_PATTERN = /auth|jwt|token|login|permission|role/i

export const go: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    result.imports = tree.rootNode
      .descendantsOfType('import_spec')
      .map((spec) => spec?.childForFieldName('path')?.text.slice(1, -1))
      .filter((specifier): specifier is string => !!specifier)
      .map((specifier): RawImport => ({ specifier, kind: 'static' }))

    const nameToClass = new Map<string, ClassNode>()
    for (const spec of tree.rootNode.descendantsOfType('type_spec')) {
      const name = spec?.childForFieldName('name')?.text
      const kind = spec?.childForFieldName('type')?.type
      if (!name || (kind !== 'struct_type' && kind !== 'interface_type')) continue
      nameToClass.set(name, {
        id: `${fileId}#${name}`,
        fileId,
        name,
        exported: isExported(name),
        methods: [],
      })
    }
    const declared = new Set<string>()
    for (const node of tree.rootNode.namedChildren) {
      const name = node.childForFieldName('name')?.text
      if (!name) continue
      if (node.type === 'function_declaration') {
        declared.add(name)
        result.functions.push({
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: isExported(name),
          kind: 'function',
        })
      } else if (node.type === 'method_declaration') {
        const receiver = node
          .childForFieldName('receiver')
          ?.descendantsOfType('type_identifier')[0]?.text
        nameToClass.get(receiver ?? '')?.methods.push(name)
      }
    }
    result.classes = [...nameToClass.values()]
    const imported = new Set(result.imports.map((raw) => raw.specifier))
    result.routes = [
      ...(imported.has('net/http') ? httpRoutes(fileId, tree, declared) : []),
      ...(imported.has('github.com/gin-gonic/gin') ? ginRoutes(fileId, tree, declared) : []),
    ]
    result.models = extractModels(fileId, tree, imported.has('gorm.io/gorm'))
    return result
  },

  createResolver(files) {
    const dirToFiles = new Map<string, string[]>()
    for (const { id } of files) {
      if (id.endsWith('_test.go')) continue
      const dir = path.posix.dirname(id)
      dirToFiles.set(dir, [...(dirToFiles.get(dir) ?? []), id])
    }
    // shortcut: matches an import to the longest folder that ends it, without reading go.mod.
    const dirs = [...dirToFiles.keys()]
      .filter((dir) => dir !== '.')
      .sort((a, b) => b.length - a.length)
    return (_from, raw) => {
      const dir = dirs.find(
        (candidate) => raw.specifier === candidate || raw.specifier.endsWith(`/${candidate}`),
      )
      return dir ? (dirToFiles.get(dir) ?? []) : []
    }
  },
}

const isExported = (name: string) => /^[A-Z]/.test(name)

function stringValue(node: Node | null | undefined): string | null {
  if (node?.type !== 'interpreted_string_literal' && node?.type !== 'raw_string_literal')
    return null
  return node.text.slice(1, -1)
}

function callParts(call: Node): { receiver: string; method: string; args: Node[] } | null {
  const callee = call.childForFieldName('function')
  if (callee?.type !== 'selector_expression') return null
  return {
    receiver: callee.childForFieldName('operand')?.text ?? '',
    method: callee.childForFieldName('field')?.text ?? '',
    args: (call.childForFieldName('arguments')?.namedChildren ?? []).filter(
      (arg): arg is Node => !!arg,
    ),
  }
}

function handlerName(node: Node | undefined): string | undefined {
  if (!node) return undefined
  if (node.type === 'func_literal') return 'inline'
  if (node.type === 'call_expression')
    return handlerName(node.childForFieldName('arguments')?.namedChildren[0] ?? undefined)
  return node.text.split('.').pop()
}

function route(
  fileId: string,
  method: HttpMethod,
  routePath: string,
  framework: 'net-http' | 'gin',
  handler: string | undefined,
  declared: Set<string>,
  auth?: string,
): RouteNode {
  return {
    id: `${fileId}#${method} ${routePath}`,
    fileId,
    method,
    path: routePath,
    framework,
    ...(handler ? { handler } : {}),
    ...(handler && declared.has(handler) ? { handlerId: `${fileId}#${handler}` } : {}),
    ...(auth ? { auth } : {}),
  }
}

/** `http.HandleFunc("/p", h)`, `mux.Handle(...)` and the Go 1.22 form `"GET /items/{id}"`. */
function httpRoutes(fileId: string, tree: Tree, declared: Set<string>): RouteNode[] {
  const routes: RouteNode[] = []
  for (const call of tree.rootNode.descendantsOfType('call_expression')) {
    const parts = call ? callParts(call) : null
    if (!parts || (parts.method !== 'HandleFunc' && parts.method !== 'Handle')) continue
    const pattern = stringValue(parts.args[0])
    const match = pattern ? /^(?:([A-Z]+)\s+)?(\/\S*)$/.exec(pattern) : null
    if (!match) continue
    const method = (match[1] ?? 'ALL') as HttpMethod
    routes.push(
      route(
        fileId,
        method,
        (match[2] ?? '').replace(/\{(\w+)(?:\.\.\.)?\}/g, ':$1'),
        'net-http',
        handlerName(parts.args[1]),
        declared,
      ),
    )
  }
  return routes
}

/** Follows `group := r.Group("/api")` within the file so prefixes and `Use(auth)` carry over. */
function ginRoutes(fileId: string, tree: Tree, declared: Set<string>): RouteNode[] {
  const variableToGroup = new Map<string, { prefix: string; auth?: string }>()
  const groupOf = (receiver: string) => variableToGroup.get(receiver) ?? { prefix: '' }

  for (const assignment of tree.rootNode.descendantsOfType([
    'short_var_declaration',
    'assignment_statement',
  ])) {
    const name = assignment?.childForFieldName('left')?.text
    const value = assignment?.childForFieldName('right')?.namedChildren[0]
    const parts = value?.type === 'call_expression' ? callParts(value) : null
    if (!name || parts?.method !== 'Group') continue
    const parent = groupOf(parts.receiver)
    const middleware = parts.args
      .slice(1)
      .map((arg) => arg.text)
      .find((text) => AUTH_PATTERN.test(text))
    variableToGroup.set(name, {
      prefix: `${parent.prefix}${stringValue(parts.args[0]) ?? ''}`,
      auth: middleware ?? parent.auth,
    })
  }
  for (const call of tree.rootNode.descendantsOfType('call_expression')) {
    const parts = call ? callParts(call) : null
    const used =
      parts?.method === 'Use'
        ? parts.args.map((arg) => arg.text).find((text) => AUTH_PATTERN.test(text))
        : undefined
    if (parts && used)
      variableToGroup.set(parts.receiver, { ...groupOf(parts.receiver), auth: used })
  }

  const routes: RouteNode[] = []
  for (const call of tree.rootNode.descendantsOfType('call_expression')) {
    const parts = call ? callParts(call) : null
    if (!parts || !GIN_METHODS.has(parts.method)) continue
    const rawPath = stringValue(parts.args[0])
    if (rawPath === null) continue
    const group = groupOf(parts.receiver)
    const handlers = parts.args.slice(1)
    const inline = handlers
      .slice(0, -1)
      .map((arg) => arg.text)
      .find((text) => AUTH_PATTERN.test(text))
    const method = (parts.method === 'Any' ? 'ALL' : parts.method) as HttpMethod
    routes.push(
      route(
        fileId,
        method,
        `${group.prefix}${rawPath}` || '/',
        'gin',
        handlerName(handlers.at(-1)),
        declared,
        inline ?? group.auth,
      ),
    )
  }
  return routes
}

// GORM -------------------------------------------------------------------

function extractModels(fileId: string, tree: Tree, usesGorm: boolean): ModelNode[] {
  if (!usesGorm) return []
  const models: ModelNode[] = []
  for (const spec of tree.rootNode.descendantsOfType('type_spec')) {
    const name = spec?.childForFieldName('name')?.text
    const struct = spec?.childForFieldName('type')
    if (!name || struct?.type !== 'struct_type') continue
    const fields: ModelField[] = []
    let isModel = false
    for (const declaration of struct.descendantsOfType('field_declaration')) {
      const type = declaration?.childForFieldName('type')?.text ?? ''
      const fieldName = declaration?.childForFieldName('name')?.text
      const tag = stringValue(declaration?.childForFieldName('tag')) ?? ''
      if (!fieldName && type === 'gorm.Model') {
        isModel = true
        fields.push(
          { name: 'ID', type: 'uint', optional: false, primaryKey: true },
          { name: 'CreatedAt', type: 'time.Time', optional: false },
          { name: 'UpdatedAt', type: 'time.Time', optional: false },
          { name: 'DeletedAt', type: 'gorm.DeletedAt', optional: true },
        )
        continue
      }
      if (!fieldName) continue
      const gormTag = /gorm:"([^"]*)"/.exec(tag)?.[1]
      if (gormTag !== undefined) isModel = true
      const target = type.replace(/^[*[\]]+/, '')
      fields.push({
        name: fieldName,
        type,
        optional: type.startsWith('*') || /^sql\.Null/.test(type),
        ...(/primaryKey/i.test(gormTag ?? '') ? { primaryKey: true } : {}),
        ...(/unique(Index)?/i.test(gormTag ?? '') ? { unique: true } : {}),
        // Scalars never name a model, so linkReferences drops the ones that match nothing.
        ...(/^[A-Z]\w*$/.test(target) ? { references: target } : {}),
      })
    }
    if (isModel) models.push({ id: `${fileId}#${name}`, fileId, name, orm: 'gorm', fields })
  }
  return models
}
