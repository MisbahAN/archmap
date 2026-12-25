import path from 'node:path'
import type { Node, Tree } from 'web-tree-sitter'
import type { RawImport } from '../extractors/imports.js'
import type {
  ClassNode,
  HttpMethod,
  ModelField,
  ModelNode,
  RouteFramework,
  RouteNode,
} from '../graph/types.js'
import { emptyAnalysis, type ImportResolver, type LanguageSupport } from './types.js'

const HTTP_DECORATORS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head'])
const AUTH_PATTERN = /auth|user|token|login|permission|security|api_?key|jwt|role/i

export const python: LanguageSupport = {
  analyze(fileId, tree) {
    const result = emptyAnalysis()
    result.imports = extractImports(tree)
    const classes = tree.rootNode.descendantsOfType('class_definition')
    for (const node of tree.rootNode.namedChildren) {
      const definition = unwrap(node)
      if (definition?.type === 'function_definition') {
        const name = definition.childForFieldName('name')?.text ?? ''
        result.functions.push({
          id: `${fileId}#${name}`,
          fileId,
          name,
          exported: !name.startsWith('_'),
          kind: 'function',
        })
      } else if (definition?.type === 'class_definition') {
        const klass = readClass(fileId, definition)
        if (klass) result.classes.push(klass)
      }
    }
    const frameworks = frameworksIn(result.imports)
    if (frameworks.length > 0) result.routes = extractRoutes(fileId, tree, frameworks, classes)
    Object.assign(result, extractModels(fileId, classes))
    return result
  },

  createResolver(files) {
    const fileIds = new Set(files.map((file) => file.id))
    const find = (dir: string, modulePath: string): string | null => {
      const base = path.posix.join(dir, modulePath)
      for (const candidate of [`${base}.py`, `${base}/__init__.py`])
        if (fileIds.has(candidate)) return candidate
      return null
    }
    const resolveModule = (from: string, specifier: string): string | null => {
      const dots = /^\.*/.exec(specifier)?.[0].length ?? 0
      const modulePath = specifier.slice(dots).replaceAll('.', '/')
      if (dots > 0) {
        let dir = path.posix.dirname(from)
        for (let i = 1; i < dots; i++) dir = path.posix.dirname(dir)
        return modulePath ? find(dir, modulePath) : find(dir, '__init__') && `${dir}/__init__.py`
      }
      // shortcut: tries the root, src/ and every parent folder of the file, not sys.path or setup.cfg.
      const roots = ['', 'src']
      for (let dir = path.posix.dirname(from); dir !== '.'; dir = path.posix.dirname(dir))
        roots.push(dir)
      for (const root of roots) {
        const found = find(root, modulePath)
        if (found) return found
      }
      return null
    }
    const resolver: ImportResolver = (from, raw) => {
      const joiner = raw.specifier.endsWith('.') ? '' : '.'
      const submodules = (raw.names ?? [])
        .map((name) => resolveModule(from, `${raw.specifier}${joiner}${name}`))
        .filter((id): id is string => id !== null)
      if (submodules.length > 0 && submodules.length === raw.names?.length) return submodules
      const module = resolveModule(from, raw.specifier)
      return [...(module ? [module] : []), ...submodules]
    }
    return resolver
  },
}

function unwrap(node: Node): Node | null {
  return node.type === 'decorated_definition' ? node.childForFieldName('definition') : node
}

function extractImports(tree: Tree): RawImport[] {
  const found: RawImport[] = []
  for (const node of tree.rootNode.descendantsOfType([
    'import_statement',
    'import_from_statement',
  ])) {
    if (!node) continue
    if (node.type === 'import_statement') {
      for (const child of node.namedChildren) {
        const target = child?.type === 'aliased_import' ? child.childForFieldName('name') : child
        if (target?.type === 'dotted_name') found.push({ specifier: target.text, kind: 'static' })
      }
    } else {
      const module = node.childForFieldName('module_name')
      if (!module) continue
      const names = node.namedChildren
        .filter((child) => child?.id !== module.id)
        .map(
          (child) =>
            (child?.type === 'aliased_import' ? child.childForFieldName('name') : child)?.text ??
            '',
        )
        .filter((name) => /^\w+$/.test(name))
      found.push({ specifier: module.text, kind: 'static', names })
    }
  }
  return found
}

function readClass(fileId: string, node: Node): ClassNode | null {
  const name = node.childForFieldName('name')?.text
  if (!name) return null
  const methods = (node.childForFieldName('body')?.namedChildren ?? [])
    .map((member) => (member ? unwrap(member) : null))
    .filter((member) => member?.type === 'function_definition')
    .map((member) => member?.childForFieldName('name')?.text ?? '')
    .filter(Boolean)
  return { id: `${fileId}#${name}`, fileId, name, exported: !name.startsWith('_'), methods }
}

// Routes -----------------------------------------------------------------

function frameworksIn(imports: RawImport[]): RouteFramework[] {
  const roots = new Set(imports.map((raw) => raw.specifier.split('.')[0]))
  return [
    ...(roots.has('fastapi') ? (['fastapi'] as const) : []),
    ...(roots.has('flask') ? (['flask'] as const) : []),
  ]
}

function stringValue(node: Node | null | undefined): string | null {
  if (node?.type !== 'string') return null
  const content = node.namedChildren.filter((child) => child?.type === 'string_content')
  return content.map((child) => child?.text ?? '').join('')
}

function keywordArgs(call: Node): Map<string, Node> {
  const args = new Map<string, Node>()
  for (const arg of call.childForFieldName('arguments')?.namedChildren ?? []) {
    const value = arg?.childForFieldName('value')
    if (arg?.type === 'keyword_argument' && value)
      args.set(arg.childForFieldName('name')?.text ?? '', value)
  }
  return args
}

function positionalArgs(call: Node): Node[] {
  return (call.childForFieldName('arguments')?.namedChildren ?? []).filter(
    (arg): arg is Node => !!arg && arg.type !== 'keyword_argument' && arg.type !== 'comment',
  )
}

function pathParams(routePath: string): string {
  return routePath.replace(/\{(\w+)(?::[^}]*)?\}/g, ':$1').replace(/<(?:[\w.]+:)?(\w+)>/g, ':$1')
}

function extractRoutes(
  fileId: string,
  tree: Tree,
  frameworks: RouteFramework[],
  classes: Array<Node | null>,
): RouteNode[] {
  const variableToPrefix = prefixes(tree)
  const pydanticModels = new Set(
    classes
      .filter((node) => node?.childForFieldName('superclasses')?.text.includes('BaseModel'))
      .map((node) => node?.childForFieldName('name')?.text ?? ''),
  )
  const routes: RouteNode[] = []

  for (const node of tree.rootNode.descendantsOfType('decorated_definition')) {
    const definition = node?.childForFieldName('definition')
    if (!node || definition?.type !== 'function_definition') continue
    const handler = definition.childForFieldName('name')?.text ?? ''
    const decorators = node.namedChildren.filter((child) => child?.type === 'decorator')
    const others: string[] = []
    const found: Array<{
      methods: HttpMethod[]
      routePath: string
      framework: RouteFramework
      call: Node
    }> = []

    for (const decorator of decorators) {
      const expression = decorator?.namedChildren[0]
      const callee =
        expression?.type === 'call' ? expression.childForFieldName('function') : expression
      const verb =
        callee?.type === 'attribute' ? callee.childForFieldName('attribute')?.text : undefined
      const receiver =
        callee?.type === 'attribute' ? callee.childForFieldName('object')?.text : undefined
      if (
        expression?.type === 'call' &&
        verb &&
        receiver &&
        (HTTP_DECORATORS.has(verb) || verb === 'route' || verb === 'api_route')
      ) {
        const rawPath = stringValue(
          positionalArgs(expression)[0] ?? keywordArgs(expression).get('path'),
        )
        if (rawPath === null) continue
        const framework = frameworks.includes('fastapi') && verb !== 'route' ? 'fastapi' : 'flask'
        const methods = HTTP_DECORATORS.has(verb)
          ? [verb.toUpperCase() as HttpMethod]
          : methodsOf(expression, framework === 'flask' ? ['GET'] : ['GET'])
        const prefix = variableToPrefix.get(receiver) ?? ''
        found.push({
          methods,
          routePath: pathParams(`${prefix}${rawPath}`) || '/',
          framework,
          call: expression,
        })
      } else if (callee?.text) {
        others.push(callee.text)
      }
    }

    for (const entry of found) {
      const methodsAuth = others.find((name) => AUTH_PATTERN.test(name))
      const dependencies = [
        ...definition.descendantsOfType('call'),
        ...entry.call.descendantsOfType('call'),
      ]
        .filter((call) => call?.childForFieldName('function')?.text === 'Depends')
        .map((call) => (call ? positionalArgs(call)[0]?.text : undefined))
        .filter((name): name is string => !!name && AUTH_PATTERN.test(name))
      const auth = methodsAuth ?? (dependencies[0] ? `Depends(${dependencies[0]})` : undefined)
      const body = (definition.childForFieldName('parameters')?.descendantsOfType('type') ?? [])
        .map((type) => type?.text ?? '')
        .find((type) => pydanticModels.has(type))
      for (const method of entry.methods) {
        routes.push({
          id: `${fileId}#${method} ${entry.routePath}`,
          fileId,
          method,
          path: entry.routePath,
          handler,
          handlerId: `${fileId}#${handler}`,
          framework: entry.framework,
          ...(auth ? { auth } : {}),
          ...(body ? { validation: `pydantic ${body}` } : {}),
        })
      }
    }
  }
  return routes
}

function methodsOf(call: Node, fallback: HttpMethod[]): HttpMethod[] {
  const list = keywordArgs(call).get('methods')
  const methods = (list?.namedChildren ?? [])
    .map((item) => stringValue(item)?.toUpperCase())
    .filter((method): method is HttpMethod => !!method)
  return methods.length > 0 ? methods : fallback
}

/** Reads `APIRouter(prefix=...)`, `Blueprint(..., url_prefix=...)` and same-file `include_router(..., prefix=...)`. */
// shortcut: a router included from another file loses that file's prefix; resolve it when users report it.
function prefixes(tree: Tree): Map<string, string> {
  const variableToPrefix = new Map<string, string>()
  for (const assignment of tree.rootNode.descendantsOfType('assignment')) {
    const value = assignment?.childForFieldName('right')
    const name = assignment?.childForFieldName('left')?.text
    if (!name || value?.type !== 'call') continue
    const maker = value.childForFieldName('function')?.text ?? ''
    if (!/(^|\.)(APIRouter|Blueprint)$/.test(maker)) continue
    const args = keywordArgs(value)
    variableToPrefix.set(name, stringValue(args.get('prefix') ?? args.get('url_prefix')) ?? '')
  }
  for (const call of tree.rootNode.descendantsOfType('call')) {
    if (
      !call?.childForFieldName('function')?.text.endsWith('include_router') &&
      !call?.childForFieldName('function')?.text.endsWith('register_blueprint')
    )
      continue
    const router = positionalArgs(call)[0]?.text
    const extra = stringValue(
      keywordArgs(call).get('prefix') ?? keywordArgs(call).get('url_prefix'),
    )
    if (router && extra && variableToPrefix.has(router))
      variableToPrefix.set(router, `${extra}${variableToPrefix.get(router)}`)
  }
  return variableToPrefix
}

// Models -----------------------------------------------------------------

const COLUMN_CALL = /(^|\.)(Column|mapped_column)$/
// Pydantic uses `Field` too, so it only counts as a column inside SQLModel classes.
const FIELD_CALL = /(^|\.)Field$/
const RELATIONSHIP_CALL = /(^|\.)[Rr]elationship$/

function extractModels(
  fileId: string,
  classes: Array<Node | null>,
): { models: ModelNode[]; superclasses: ModelNode[] } {
  const models: ModelNode[] = []
  const superclasses: ModelNode[] = []
  for (const klass of classes) {
    const name = klass?.childForFieldName('name')?.text
    const body = klass?.childForFieldName('body')
    if (!klass || !name || !body) continue
    const bases =
      klass.childForFieldName('superclasses')?.namedChildren.map((base) => base?.text ?? '') ?? []

    // SQLModel marks a table with `table=True`; its plain annotations are columns too.
    const sqlmodelTable = bases.some((base) => base.replace(/\s/g, '') === 'table=True')
    const sqlmodelParent = !sqlmodelTable && bases.includes('SQLModel')
    const sqlmodel = sqlmodelTable || sqlmodelParent

    let table: string | undefined
    let abstract = false
    let columns = 0
    const fields: ModelField[] = []
    for (const statement of body.namedChildren) {
      const assignment =
        statement?.type === 'expression_statement' ? statement.namedChildren[0] : null
      if (assignment?.type !== 'assignment') continue
      const attribute = assignment.childForFieldName('left')?.text ?? ''
      const value = assignment.childForFieldName('right')
      const annotation = assignment.childForFieldName('type')
      if (attribute === '__tablename__') table = stringValue(value) ?? undefined
      else if (attribute === '__abstract__') abstract = value?.text === 'True'
      else if (value?.type === 'call') {
        if (COLUMN_CALL.test(value.childForFieldName('function')?.text ?? '')) columns++
        const field = readField(attribute, value, annotation, sqlmodel)
        if (field) fields.push(field)
      } else if (sqlmodel && annotation && !annotation.text.startsWith('ClassVar')) {
        fields.push({
          name: attribute,
          type: annotation.text,
          optional: /Optional|None/.test(annotation.text),
        })
      }
    }
    const id = `${fileId}#${name}`
    if (sqlmodelParent) {
      superclasses.push({ id, fileId, name, orm: 'sqlmodel', fields })
      continue
    }
    const isModelBase = bases.some((base) => /(^|\.)(\w*Base|Model|DeclarativeBase)$/.test(base))
    if (abstract || !(sqlmodelTable || (columns > 0 && (table || isModelBase)))) continue
    const parent = bases.find((base) => base !== 'SQLModel' && !base.includes('='))
    models.push({
      id,
      fileId,
      name,
      orm: sqlmodel ? 'sqlmodel' : 'sqlalchemy',
      // SQLModel names the table after the lowercased class when none is given.
      ...(table || sqlmodelTable ? { table: table ?? name.toLowerCase() } : {}),
      ...(sqlmodelTable && parent ? { extends: parent } : {}),
      fields,
    })
  }
  return { models, superclasses }
}

function readField(
  name: string,
  call: Node,
  annotation: Node | null,
  sqlmodel: boolean,
): ModelField | null {
  const callee = call.childForFieldName('function')?.text ?? ''
  const args = keywordArgs(call)
  const mapped = annotation?.text.replace(/^Mapped\[(.*)\]$/s, '$1')
  const flag = (key: string) => args.get(key)?.text === 'True'

  if (RELATIONSHIP_CALL.test(callee)) {
    const target =
      stringValue(positionalArgs(call)[0]) ?? positionalArgs(call)[0]?.text ?? modelName(mapped)
    if (!target) return null
    const many =
      /^(list|List|Sequence|set|Set)\b/.test(mapped ?? '') || args.get('uselist')?.text === 'True'
    return {
      name,
      type: many ? `${target}[]` : target,
      optional: /Optional|None/.test(mapped ?? ''),
      references: target,
    }
  }
  if (!(COLUMN_CALL.test(callee) || (sqlmodel && FIELD_CALL.test(callee)))) return null

  const positional = positionalArgs(call)
  const typeNode = positional.find(
    (arg) => arg.type !== 'string' && !arg.text.startsWith('ForeignKey'),
  )
  const foreignKey =
    [...positional, ...call.descendantsOfType('call')]
      .filter(
        (node) =>
          node?.type === 'call' && node.childForFieldName('function')?.text === 'ForeignKey',
      )
      .map((node) => (node ? stringValue(positionalArgs(node)[0]) : null))[0] ??
    stringValue(args.get('foreign_key') ?? null)
  const type = mapped ?? typeNode?.text.replace(/\(.*$/s, '') ?? 'unknown'
  const primaryKey = flag('primary_key')
  const nullable = args.get('nullable')?.text
  return {
    name,
    type: type.replace(/^Optional\[(.*)\]$/, '$1'),
    optional: nullable ? nullable === 'True' : mapped ? /Optional|None/.test(mapped) : !primaryKey,
    ...(primaryKey ? { primaryKey } : {}),
    ...(flag('unique') ? { unique: true } : {}),
    ...(foreignKey ? { references: foreignKey.split('.')[0] } : {}),
  }
}

function modelName(mapped: string | undefined): string | undefined {
  return (
    mapped
      ?.replace(/^(?:Optional|list|List|Sequence|set|Set)\[(.*)\]$/, '$1')
      .replace(/["']/g, '')
      .replace(/\s*\|\s*None$/, '') || undefined
  )
}
