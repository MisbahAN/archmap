import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AiSummary } from '../ai/prompts.js'
import type { AnalysisGraph, Orm, RouteFramework } from '../graph/types.js'
import { renderJson } from './json.js'
import {
  renderApiDiagram,
  renderDataFlow,
  renderErDiagram,
  renderSystemArchitecture,
  resourceOf,
} from './mermaid.js'

// Core and the CLI bundle both keep `templates/` one level above their `dist/`.
const templatesDir = fileURLToPath(new URL('../templates/', import.meta.url))
const INSTALL_COMMAND = 'npx @misbahan/archmap'
const MAX_FLOWS = 200
const MAX_ENTITIES = 3000

// Typed on the unions so a new ORM or framework cannot ship without a name here.
const ORM_NAMES: Record<Exclude<Orm, 'unknown'>, string> = {
  prisma: 'Prisma',
  drizzle: 'Drizzle',
  typeorm: 'TypeORM',
  sqlalchemy: 'SQLAlchemy',
  sqlmodel: 'SQLModel',
  gorm: 'GORM',
  jpa: 'JPA',
  efcore: 'EF Core',
}
const FRAMEWORK_NAMES: Record<Exclude<RouteFramework, 'unknown' | 'next-pages'>, string> = {
  express: 'Express',
  fastify: 'Fastify',
  koa: 'Koa',
  'next-app': 'Next.js',
  fastapi: 'FastAPI',
  flask: 'Flask',
  'net-http': 'net/http',
  gin: 'Gin',
  spring: 'Spring',
  aspnet: 'ASP.NET',
}

function nameList(names: Record<string, string>): string {
  const list = Object.values(names)
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

/** `<` becomes an escape so scanned text can never close the script tag or open a comment. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function dataScript(id: string, value: unknown): string {
  return `<script type="application/json" id="${id}">${jsonForScript(value)}</script>`
}

/** Returns one self-contained file: styles, scripts, Mermaid and the data are all inline. */
export async function renderHtml(
  graph: AnalysisGraph,
  version: string,
  ai?: AiSummary,
): Promise<string> {
  const read = (file: string) => readFile(path.join(templatesDir, file), 'utf8')
  const [template, styles, app, mermaid, panZoom] = await Promise.all([
    read('archmap-report.html'),
    read('styles.css'),
    read('app.js'),
    read('vendor/mermaid.min.js'),
    read('vendor/svg-pan-zoom.min.js'),
  ])

  const architecture = renderSystemArchitecture(graph)
  const schema = renderErDiagram(graph)
  const api = renderApiDiagram(graph)
  const { stats } = graph

  // The HTTP server is the main story when there is one, so it opens first.
  const httpFirst = [...graph.entryPoints].sort(
    (a, b) => Number(b.kind === 'http-route') - Number(a.kind === 'http-route'),
  )
  const flows = httpFirst.slice(0, MAX_FLOWS).flatMap((entry) => {
    const diagram = renderDataFlow(graph, entry.id)
    if (!diagram) return []
    const reached = (diagram.source.match(/participant p\d+/g) ?? []).length - 1
    return [
      {
        id: entry.id,
        kind: entry.kind,
        label: entry.label,
        summary: `Starts in ${entry.fileId} and follows its imports. ${diagram.note ?? ''}`.trim(),
        meta: [
          ['entry', entry.label],
          ['file', entry.fileId],
          ['files reached', String(reached)],
        ],
        mermaidCode: diagram.source,
      },
    ]
  })

  const entities = [
    ...graph.models.map((model) => ({ type: 'model', name: model.name, path: model.fileId })),
    ...graph.classes.map((node) => ({
      // Go's classes are structs and interfaces, so "class" would be wrong.
      type: node.fileId.endsWith('.go') ? 'type' : 'class',
      name: node.name,
      path: node.fileId,
    })),
    ...[...graph.functions]
      .sort((a, b) => Number(b.exported) - Number(a.exported))
      .map((node) => ({ type: 'function', name: node.name, path: node.fileId })),
  ]

  const values: Record<string, string> = {
    PROJECT_NAME: escapeHtml(graph.project.name),
    VERSION: escapeHtml(version),
    FILES_COUNT: String(stats.fileCount),
    LOC_COUNT: String(stats.lineCount),
    MODULES_COUNT: String(stats.moduleCount),
    ROUTES_COUNT: String(stats.routeCount),
    MODELS_COUNT: String(stats.modelCount),
    DEPS_COUNT: String(stats.dependencyCount),
    ANALYSIS_TIME: escapeHtml(`${graph.project.analyzedAt.slice(0, 16).replace('T', ' ')} UTC`),
    TIMESTAMP: escapeHtml(graph.project.analyzedAt),
    INSTALL_COMMAND,
    HEAD_ARCH: head(
      'System architecture',
      escapeHtml(`${stats.moduleCount} modules in ${stats.fileCount} files`),
      architecture?.note ??
        'Each node is a directory. An arrow means files in one directory import files in the other; the number counts the imports.',
      [
        [
          'languages',
          [...new Set(graph.files.map((file) => file.language))].sort().join(', ') || 'none',
        ],
        ['imports', String(graph.imports.length)],
        ['entry points', String(graph.entryPoints.length)],
      ],
    ),
    HEAD_SCHEMA: schemaHead(graph),
    HEAD_API: apiHead(graph),
    HEAD_DETAILS: head(
      'Details',
      'Files, entities and dependencies',
      entities.length > MAX_ENTITIES
        ? `Showing the first ${MAX_ENTITIES} of ${entities.length} entities. The JSON has all of them.`
        : 'Search and filter what archmap found.',
      [
        ['classes', String(graph.classes.length)],
        ['functions', String(graph.functions.length)],
        ['models', String(graph.models.length)],
      ],
    ),
    EMPTY_ARCH: architecture
      ? ''
      : empty('No source files found.', 'archmap did not find files in a supported language.'),
    EMPTY_SCHEMA: schema
      ? ''
      : empty('No database models detected.', `This version reads ${nameList(ORM_NAMES)} models.`),
    EMPTY_API: api
      ? ''
      : empty('No API routes detected.', `This version reads ${nameList(FRAMEWORK_NAMES)} routes.`),
    AI_CALLOUT: ai
      ? `<div class="insights"><div><b>AI summary</b> by ${escapeHtml(ai.provider)} (${escapeHtml(ai.model)}). It can be wrong.${summaryHtml(ai.text)}</div></div>`
      : '',
    DATA_SCRIPTS: [
      dataScript('__diagrams', {
        arch: architecture?.source ?? null,
        schema: schema?.source ?? null,
        api: api?.source ?? null,
      }),
      dataScript('__data_flows', flows),
      dataScript(
        '__api_routes',
        graph.routes.map((route) => ({
          method: route.method,
          path: route.path,
          handler: route.handler ?? '',
          auth: route.auth ?? '',
          validation: route.validation ?? '',
        })),
      ),
      dataScript(
        '__files',
        graph.files.map((file) => ({
          path: file.path,
          ext: path.posix.extname(file.path).slice(1),
          loc: file.lines,
          kind: file.role ?? 'other',
        })),
      ),
      dataScript('__entities', entities.slice(0, MAX_ENTITIES)),
      dataScript(
        '__deps',
        graph.dependencies.map((dep) => ({
          name: dep.name,
          version: dep.version,
          type: dep.dev ? 'dev' : 'production',
        })),
      ),
      // The Export JSON button downloads exactly this text.
      `<script type="application/json" id="__graph">${renderJson(graph).replace(/</g, '\\u003c')}</script>`,
    ].join('\n'),
    STYLES: styles,
    SCRIPT_MERMAID: inlineScript(mermaid),
    SCRIPT_PANZOOM: inlineScript(panZoom),
    SCRIPT_APP: inlineScript(app),
  }
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match)
}

function inlineMarkup(escaped: string): string {
  return escaped.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
}

/** Escapes first, then renders only bold, code, bullet lists and paragraphs. */
export function summaryHtml(text: string): string {
  const blocks: string[] = []
  let items: string[] = []
  const flush = () => {
    if (items.length) blocks.push(`<ul>${items.join('')}</ul>`)
    items = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const bullet = /^(?:[-*]|\d+\.)\s+(.*)$/.exec(line)
    if (bullet) items.push(`<li>${inlineMarkup(escapeHtml(bullet[1] ?? ''))}</li>`)
    else {
      flush()
      if (line) blocks.push(`<p>${inlineMarkup(escapeHtml(line))}</p>`)
    }
  }
  flush()
  return blocks.join('')
}

function inlineScript(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1')
}

function empty(title: string, reason: string): string {
  return `<div class="empty-state">${escapeHtml(`${title} ${reason}`)}</div>`
}

function head(
  kicker: string,
  titleHtml: string,
  text: string,
  keyValues: Array<[string, string]>,
): string {
  const rows = keyValues
    .map(
      ([key, value]) =>
        `<div class="kv"><span class="k">${escapeHtml(key)}</span><span class="v">${escapeHtml(value)}</span></div>`,
    )
    .join('')
  return `<div class="section-head"><div><div class="kicker">${escapeHtml(kicker)}</div><h2>${titleHtml}</h2><p>${escapeHtml(text)}</p></div><div class="meta-list">${rows}</div></div>`
}

function schemaHead(graph: AnalysisGraph): string {
  const files = [...new Set(graph.models.map((model) => model.fileId))]
  const orms = [...new Set(graph.models.map((model) => model.orm))].sort()
  const relations = graph.models.reduce(
    (sum, model) =>
      sum + model.fields.filter((field) => field.references && !field.type.endsWith('[]')).length,
    0,
  )
  if (graph.models.length === 0)
    return head(
      'Schema / ERD',
      'No models detected',
      `archmap reads ${nameList(ORM_NAMES)} models. Add one and run it again.`,
      [['models', '0']],
    )
  const where =
    files.length === 1
      ? `<span class="mono accent">${escapeHtml(files[0] ?? '')}</span>`
      : `${files.length} files`
  return head(
    'Schema / ERD',
    `${graph.models.length} models detected in ${where}`,
    'Relations come from field references. A nullable field is marked in the diagram.',
    [
      ['models', String(graph.models.length)],
      ['relations', String(relations)],
      ['orm', orms.join(', ')],
    ],
  )
}

function apiHead(graph: AnalysisGraph): string {
  if (graph.routes.length === 0)
    return head(
      'API surface',
      'No endpoints detected',
      'archmap found no routes in a supported framework.',
      [['routes', '0']],
    )
  const resources = new Set(graph.routes.map(resourceOf))
  const frameworks = [...new Set(graph.routes.map((route) => route.framework))].sort()
  return head(
    'API surface',
    `${graph.routes.length} endpoints across ${resources.size} resource groups`,
    'Auth and validation show only where archmap saw them in the route definition. A dash means not detected, not absent.',
    [
      ['frameworks', frameworks.join(', ')],
      ['auth seen', String(graph.routes.filter((route) => route.auth).length)],
      ['validation seen', String(graph.routes.filter((route) => route.validation).length)],
    ],
  )
}
