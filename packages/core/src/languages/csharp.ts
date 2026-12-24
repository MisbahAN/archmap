import type { Node, Tree } from 'web-tree-sitter'
import type { HttpMethod, ModelField, ModelNode, RouteNode } from '../graph/types.js'
import { emptyAnalysis, type LanguageSupport } from './types.js'

const TYPE_NODES = [
  'class_declaration',
  'interface_declaration',
  'record_declaration',
  'struct_declaration',
  'enum_declaration',
]
const VERBS: Record<string, HttpMethod> = {
  HttpGet: 'GET',
  HttpPost: 'POST',
  HttpPut: 'PUT',
  HttpPatch: 'PATCH',
  HttpDelete: 'DELETE',
  HttpOptions: 'OPTIONS',
  HttpHead: 'HEAD',
}
const MINIMAL_VERBS: Record<string, HttpMethod> = {
  MapGet: 'GET',
  MapPost: 'POST',
  MapPut: 'PUT',
  MapPatch: 'PATCH',
  MapDelete: 'DELETE',
}

export const csharp: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    const root = tree.rootNode

    for (const node of root.descendantsOfType([
      'namespace_declaration',
      'file_scoped_namespace_declaration',
    ])) {
      const name = node?.childForFieldName('name')?.text
      if (name) result.namespaces.push(name)
    }
    for (const node of root.descendantsOfType('using_directive')) {
      // `using A = B.C;` keeps the target; `using static A.B;` points at a class, so use its namespace.
      const names =
        node?.namedChildren.filter(
          (child) => child?.type === 'identifier' || child?.type === 'qualified_name',
        ) ?? []
      const target = names.at(-1)?.text
      if (!target) continue
      const isStatic = node?.children.some((child) => child?.type === 'static')
      result.imports.push({
        specifier: isStatic ? target.replace(/\.\w+$/, '') : target,
        kind: 'static',
      })
    }

    for (const node of root.descendantsOfType(TYPE_NODES)) {
      const name = node?.childForFieldName('name')?.text
      if (!node || !name) continue
      const methods = (node.childForFieldName('body')?.namedChildren ?? [])
        .filter((member) => member?.type === 'method_declaration')
        .map((member) => member?.childForFieldName('name')?.text ?? '')
      result.classes.push({
        id: `${fileId}#${name}`,
        fileId,
        name,
        exported: modifiers(node).includes('public'),
        methods,
      })
    }

    result.routes = [...controllerRoutes(fileId, tree), ...minimalRoutes(fileId, tree)]
    const { candidates, dbSets } = entities(fileId, tree)
    result.modelCandidates = candidates
    result.modelNames = dbSets
    return result
  },

  createResolver(files) {
    const namespaceToFiles = new Map<string, string[]>()
    for (const { id, namespaces } of files)
      for (const namespace of namespaces)
        namespaceToFiles.set(namespace, [...(namespaceToFiles.get(namespace) ?? []), id])
    return (_from, raw) => namespaceToFiles.get(raw.specifier) ?? []
  },
}

const modifiers = (node: Node): string[] =>
  node.namedChildren.filter((child) => child?.type === 'modifier').map((child) => child?.text ?? '')

interface Attribute {
  name: string
  node: Node
}

function attributesOf(node: Node): Attribute[] {
  return node.namedChildren
    .filter((child) => child?.type === 'attribute_list')
    .flatMap((list) => list?.namedChildren ?? [])
    .filter((child): child is Node => child?.type === 'attribute')
    .map((attribute) => ({
      name: (attribute.childForFieldName('name')?.text ?? '').replace(/Attribute$/, ''),
      node: attribute,
    }))
}

function firstString(node: Node): string | undefined {
  const literal = node.descendantsOfType('string_literal')[0]
  return literal?.text.replace(/^@?"|"$/g, '')
}

function routePath(parts: Array<string | undefined>, controller = ''): string {
  const joined = `/${parts.filter(Boolean).join('/')}`
    .replace(/\[controller\]/gi, controller)
    .replace(/\[(action|area)\]/gi, ':$1')
    .replace(/\{(\w+)(?::[^}]*)?\??\}/g, ':$1')
    .replace(/\/+/g, '/')
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined
}

function controllerRoutes(fileId: string, tree: Tree): RouteNode[] {
  const routes: RouteNode[] = []
  for (const klass of tree.rootNode.descendantsOfType('class_declaration')) {
    const name = klass?.childForFieldName('name')?.text
    const bases = klass?.descendantsOfType('base_list')[0]?.text ?? ''
    const attributes = klass ? attributesOf(klass) : []
    if (!klass || !name) continue
    if (!attributes.some((a) => a.name === 'ApiController') && !/Controller(Base)?\b/.test(bases))
      continue
    const controller = name.replace(/Controller$/, '').toLowerCase()
    const prefix = attributes.find((a) => a.name === 'Route')
    const classAuth = attributes.some((a) => a.name === 'Authorize')

    for (const method of klass.childForFieldName('body')?.namedChildren ?? []) {
      if (method?.type !== 'method_declaration') continue
      const methodAttributes = attributesOf(method)
      const verb = methodAttributes.find((a) => a.name in VERBS)
      const own = methodAttributes.find((a) => a.name === 'Route')
      if (!verb && !own) continue
      const handler = method.childForFieldName('name')?.text ?? ''
      const authorize = methodAttributes.find((a) => a.name === 'Authorize')
      const anonymous = methodAttributes.some((a) => a.name === 'AllowAnonymous')
      const auth = anonymous
        ? undefined
        : authorize
          ? authText(authorize)
          : classAuth
            ? '[Authorize]'
            : undefined
      const template = firstString((verb ?? own)?.node as Node)
      const routeVerb = verb ? (VERBS[verb.name] as HttpMethod) : 'ALL'
      const full = routePath([prefix ? firstString(prefix.node) : undefined, template], controller)
      routes.push({
        id: `${fileId}#${routeVerb} ${full}`,
        fileId,
        method: routeVerb,
        path: full,
        handler,
        handlerId: `${fileId}#${name}`,
        framework: 'aspnet',
        ...(auth ? { auth } : {}),
        ...(method.text.includes('ModelState.IsValid') ? { validation: 'ModelState' } : {}),
      })
    }
  }
  return routes
}

function authText(attribute: Attribute): string {
  const detail = /(Roles|Policy)\s*=\s*"([^"]*)"/.exec(attribute.node.text)
  return detail ? `[Authorize] ${detail[1]}=${detail[2]}` : '[Authorize]'
}

/** `app.MapGet("/p", handler)` and `app.MapGroup("/api")` variables, as in the .NET minimal API. */
function minimalRoutes(fileId: string, tree: Tree): RouteNode[] {
  const variableToPrefix = new Map<string, string>()
  for (const declarator of tree.rootNode.descendantsOfType('variable_declarator')) {
    const value = declarator?.namedChildren.find((child) => child?.type === 'invocation_expression')
    if (declarator && value?.text.includes('MapGroup('))
      variableToPrefix.set(
        declarator.childForFieldName('name')?.text ?? '',
        firstString(value) ?? '',
      )
  }
  const routes: RouteNode[] = []
  for (const call of tree.rootNode.descendantsOfType('invocation_expression')) {
    const callee = call?.childForFieldName('function')
    const verbName =
      callee?.type === 'member_access_expression'
        ? callee.childForFieldName('name')?.text
        : undefined
    const verb = verbName ? MINIMAL_VERBS[verbName] : undefined
    if (!call || !callee || !verb) continue
    const template = firstString(call.childForFieldName('arguments') ?? call)
    if (template === undefined) continue
    const receiver = callee.childForFieldName('expression')?.text ?? ''
    const full = routePath([variableToPrefix.get(receiver), template])
    const chained =
      call.parent?.type === 'member_access_expression' &&
      call.parent.text.includes('RequireAuthorization')
    routes.push({
      id: `${fileId}#${verb} ${full}`,
      fileId,
      method: verb,
      path: full,
      framework: 'aspnet',
      ...(chained ? { auth: 'RequireAuthorization' } : {}),
    })
  }
  return routes
}

// EF Core ----------------------------------------------------------------

function entities(fileId: string, tree: Tree): { candidates: ModelNode[]; dbSets: string[] } {
  const dbSets = tree.rootNode
    .descendantsOfType('generic_name')
    .filter(
      (node) =>
        node?.childForFieldName('name')?.text === 'DbSet' ||
        node?.namedChildren[0]?.text === 'DbSet',
    )
    .map((node) => /<\s*([\w.]+)\s*>/.exec(node?.text ?? '')?.[1] ?? '')
    .filter(Boolean)

  const candidates: ModelNode[] = []
  for (const klass of tree.rootNode.descendantsOfType('class_declaration')) {
    const name = klass?.childForFieldName('name')?.text
    if (!klass || !name) continue
    const classAttributes = attributesOf(klass)
    const fields: ModelField[] = []
    for (const property of klass.childForFieldName('body')?.namedChildren ?? []) {
      if (property?.type !== 'property_declaration') continue
      const attributes = attributesOf(property)
      if (attributes.some((a) => a.name === 'NotMapped')) continue
      const type = property.childForFieldName('type')?.text ?? 'unknown'
      const fieldName = property.childForFieldName('name')?.text ?? ''
      const key =
        attributes.some((a) => a.name === 'Key') || fieldName === 'Id' || fieldName === `${name}Id`
      const target = /^(?:\w+<)?([A-Z]\w*)>?\??$/.exec(type)?.[1]
      fields.push({
        name: fieldName,
        type,
        optional:
          !key &&
          !attributes.some((a) => a.name === 'Required') &&
          (type.endsWith('?') ||
            !/^(int|long|short|bool|decimal|double|float|Guid|DateTime|string)$/.test(type)),
        ...(key ? { primaryKey: true } : {}),
        ...(target ? { references: target } : {}),
      })
    }
    if (fields.length === 0) continue
    const table = classAttributes.find((a) => a.name === 'Table')
    const tableName = table ? firstString(table.node) : undefined
    candidates.push({
      id: `${fileId}#${name}`,
      fileId,
      name,
      orm: 'efcore',
      ...(tableName ? { table: tableName } : {}),
      fields,
    })
  }
  const tableNames = candidates.filter((model) => model.table).map((model) => model.name)
  return { candidates, dbSets: [...dbSets, ...tableNames] }
}
