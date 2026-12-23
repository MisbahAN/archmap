import type { Node, Tree } from 'web-tree-sitter'
import type { HttpMethod, RouteFramework, RouteNode, Warning } from '../graph/types.js'

export interface RouteInput {
  fileId: string
  tree: Tree
  /** Every import specifier in the file, used to tell which framework it is written for. */
  specifiers: string[]
}

export interface RouteResult {
  routes: RouteNode[]
  warnings: Warning[]
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'] as const
const AUTH_NAMES = new Set([
  'authenticate',
  'requireAuth',
  'isAuthenticated',
  'passport.authenticate',
])
const VALIDATION_LIBS = ['zod', 'yup', 'joi', '@hapi/joi']
const VALIDATION_CALLS = new Set([
  'parse',
  'safeParse',
  'validate',
  'validateSync',
  'validateAsync',
])

const APP_ROUTE = /(?:^|\/)app\/(?:(.*)\/)?route\.[cm]?[jt]sx?$/
const PAGES_API = /(?:^|\/)pages\/api\/(.+)\.[cm]?[jt]sx?$/

const EXPRESS_LIKE: Array<[string, RouteFramework]> = [
  ['express', 'express'],
  ['fastify', 'fastify'],
  ['koa', 'koa'],
  ['@koa/router', 'koa'],
  ['koa-router', 'koa'],
]

export function extractRoutes(input: RouteInput): RouteResult {
  const appMatch = APP_ROUTE.exec(input.fileId)
  if (appMatch) return nextAppRoutes(input, appMatch[1] ?? '')
  const pagesMatch = PAGES_API.exec(input.fileId)
  if (pagesMatch)
    return nextPagesRoute(input, `api/${(pagesMatch[1] ?? '').replace(/(^|\/)index$/, '')}`)

  const framework = EXPRESS_LIKE.find(([name]) => input.specifiers.includes(name))?.[1]
  return framework ? callRoutes(input, framework) : { routes: [], warnings: [] }
}

function route(
  fileId: string,
  method: HttpMethod,
  routePath: string,
  rest: Partial<RouteNode> & { framework: RouteFramework },
): RouteNode {
  return { id: `${fileId}#${method} ${routePath}`, fileId, method, path: routePath, ...rest }
}

// Next.js -----------------------------------------------------------------

function nextSegments(dir: string): string {
  const segments = dir
    .split('/')
    .filter((segment) => segment && !/^\(.*\)$/.test(segment) && !segment.startsWith('@'))
    .map((segment) => {
      const rest = /^\[\[?\.\.\.(.+?)\]\]?$/.exec(segment)
      if (rest) return `:${rest[1]}*`
      const param = /^\[(.+)\]$/.exec(segment)
      return param ? `:${param[1]}` : segment
    })
  return `/${segments.join('/')}`
}

function nextAppRoutes(input: RouteInput, dir: string): RouteResult {
  const routePath = nextSegments(dir)
  const exported = new Set<string>()
  for (const node of input.tree.rootNode.namedChildren) {
    if (node.type !== 'export_statement') continue
    const declaration = node.childForFieldName('declaration')
    if (declaration?.type === 'function_declaration') {
      exported.add(declaration.childForFieldName('name')?.text ?? '')
    } else if (declaration) {
      for (const declarator of declaration.descendantsOfType('variable_declarator')) {
        exported.add(declarator?.childForFieldName('name')?.text ?? '')
      }
    }
    for (const specifier of node.descendantsOfType('export_specifier')) {
      exported.add(specifier?.childForFieldName('name')?.text ?? '')
    }
  }
  const routes = METHODS.filter((method) => exported.has(method)).map((method) =>
    route(input.fileId, method, routePath, { framework: 'next-app', handler: method }),
  )
  return { routes, warnings: [] }
}

function nextPagesRoute(input: RouteInput, dir: string): RouteResult {
  const methods = new Set<HttpMethod>()
  const readsMethod = (node: Node | null) =>
    node?.type === 'member_expression' && node.childForFieldName('property')?.text === 'method'

  for (const node of input.tree.rootNode.descendantsOfType([
    'binary_expression',
    'switch_statement',
  ])) {
    if (!node) continue
    if (node.type === 'binary_expression') {
      const left = node.childForFieldName('left')
      const right = node.childForFieldName('right')
      const literal = readsMethod(left) ? right : readsMethod(right) ? left : null
      const value = literal?.type === 'string' ? literal.text.slice(1, -1) : ''
      if (isMethod(value)) methods.add(value)
    } else if (
      node.childForFieldName('value')?.descendantsOfType('member_expression').some(readsMethod)
    ) {
      for (const switchCase of node.descendantsOfType('switch_case')) {
        const test = switchCase?.childForFieldName('value')
        const value = test?.type === 'string' ? test.text.slice(1, -1) : ''
        if (isMethod(value)) methods.add(value)
      }
    }
  }
  const routePath = nextSegments(dir)
  const found = [...methods].sort()
  const list: HttpMethod[] = found.length > 0 ? found : ['ALL']
  return {
    routes: list.map((method) =>
      route(input.fileId, method, routePath, { framework: 'next-pages' }),
    ),
    warnings: [],
  }
}

function isMethod(value: string): value is (typeof METHODS)[number] {
  return (METHODS as readonly string[]).includes(value)
}

// Express, Fastify, Koa -----------------------------------------------------

function callRoutes(input: RouteInput, framework: RouteFramework): RouteResult {
  const routes: RouteNode[] = []
  const warnings: Warning[] = []
  const validationLib = VALIDATION_LIBS.find((lib) => input.specifiers.includes(lib))

  for (const call of input.tree.rootNode.descendantsOfType('call_expression')) {
    const callee = call?.childForFieldName('function')
    if (!call || callee?.type !== 'member_expression') continue
    const name = callee.childForFieldName('property')?.text ?? ''
    const args = call.childForFieldName('arguments')?.namedChildren ?? []
    const first = args[0]

    if (name === 'route' && first?.type === 'object') {
      const found = optionRoutes(input, framework, first, validationLib)
      routes.push(...found.routes)
      warnings.push(...found.warnings)
      continue
    }
    const method = name.toUpperCase()
    // `app.get('setting')` and `cache.get('/key')` have no handler, so they are not routes.
    if (!(isMethod(method) || method === 'ALL') || !first || args.length < 2) continue

    const routePath = literalPath(first)
    if (routePath === null) {
      // `cache.get(key)` is not a route; only complain when handlers follow the path.
      if (args.length > 1 && args.slice(1).some(isFunctionLike)) {
        warnings.push({
          file: input.fileId,
          kind: 'other',
          message: `dynamic route path skipped (${first.text.slice(0, 40)})`,
        })
      }
      continue
    }
    if (!routePath.startsWith('/')) continue

    const handlers = args.slice(1)
    const last = handlers[handlers.length - 1]
    const middleware = handlers.slice(0, -1)
    routes.push(
      route(input.fileId, method, routePath, {
        framework,
        handler: last ? handlerName(last) : undefined,
        auth: findAuth(middleware),
        validation: validationLib && usesValidation(handlers) ? validationLib : undefined,
      }),
    )
  }
  return { routes, warnings }
}

function optionRoutes(
  input: RouteInput,
  framework: RouteFramework,
  options: Node,
  validationLib: string | undefined,
): RouteResult {
  const keyToValue = new Map<string, Node>()
  for (const pair of options.namedChildren) {
    const key = pair?.childForFieldName('key')?.text.replace(/^['"]|['"]$/g, '')
    const value = pair?.childForFieldName('value')
    if (key && value) keyToValue.set(key, value)
  }
  const urlNode = keyToValue.get('url') ?? keyToValue.get('path')
  const routePath = urlNode ? literalPath(urlNode) : null
  if (routePath === null) {
    return {
      routes: [],
      warnings: [{ file: input.fileId, kind: 'other', message: 'dynamic route path skipped' }],
    }
  }
  const methodNode = keyToValue.get('method')
  const methodTexts =
    methodNode?.type === 'array'
      ? methodNode.namedChildren.map((n) => n?.text ?? '')
      : [methodNode?.text ?? '']
  const methods = methodTexts
    .map((text) => text.replace(/^['"]|['"]$/g, '').toUpperCase())
    .filter(isMethod)

  const handler = keyToValue.get('handler')
  const hooks = [...keyToValue].filter(([key]) => key !== 'handler').map(([, value]) => value)
  const auth = findAuth(hooks)
  const validation =
    validationLib &&
    (keyToValue.has('schema') || usesValidation([...hooks, ...(handler ? [handler] : [])]))
      ? validationLib
      : undefined
  return {
    routes: methods.sort().map((method) =>
      route(input.fileId, method, routePath, {
        framework,
        handler: handler ? handlerName(handler) : undefined,
        auth,
        validation,
      }),
    ),
    warnings: [],
  }
}

function literalPath(node: Node): string | null {
  if (node.type === 'string') return node.text.slice(1, -1)
  if (
    node.type === 'template_string' &&
    node.namedChildren.every((child) => child?.type !== 'template_substitution')
  ) {
    return node.text.slice(1, -1)
  }
  return null
}

function isFunctionLike(node: Node): boolean {
  return [
    'arrow_function',
    'function_expression',
    'function',
    'identifier',
    'member_expression',
  ].includes(node.type)
}

function handlerName(node: Node): string {
  return node.type === 'identifier' || node.type === 'member_expression' ? node.text : 'inline'
}

/** Looks through middleware arguments but not into function bodies, so a call inside a handler does not count. */
function findAuth(nodes: Node[]): string | undefined {
  for (const node of nodes) {
    for (const candidate of shallowNodes(node)) {
      if (
        ['identifier', 'member_expression'].includes(candidate.type) &&
        AUTH_NAMES.has(candidate.text)
      ) {
        return candidate.text
      }
    }
  }
  return undefined
}

function usesValidation(nodes: Node[]): boolean {
  return nodes.some((node) =>
    node.descendantsOfType('call_expression').some((call) => {
      const callee = call?.childForFieldName('function')
      const name =
        callee?.type === 'member_expression'
          ? callee.childForFieldName('property')?.text
          : callee?.text
      return !!name && (VALIDATION_CALLS.has(name) || /^(validate|zValidator)/.test(name))
    }),
  )
}

function shallowNodes(node: Node): Node[] {
  const found: Node[] = [node]
  if (/function|arrow_function/.test(node.type)) return found
  for (const child of node.namedChildren) if (child) found.push(...shallowNodes(child))
  return found
}
