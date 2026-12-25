import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AiSummary } from '../ai/prompts.js'
import type { AnalysisGraph, Language, Orm, RouteFramework } from '../graph/types.js'
import { importTree } from './flow.js'
import { renderJson } from './json.js'
import { layoutArchitecture, layoutSchema } from './layout.js'
import { dependencyStat } from './markdown.js'
import { renderErDiagram, renderSystemArchitecture, resourceOf } from './mermaid.js'
import { layoutSystem, systemGap } from './system.js'

// Core and the CLI bundle both keep `templates/` one level above their `dist/`.
const templatesDir = fileURLToPath(new URL('../templates/', import.meta.url))
const MAX_FLOWS = 200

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

const LANGUAGE_NAMES: Record<Language, string> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  python: 'Python',
  go: 'Go',
  java: 'Java',
  csharp: 'C#',
  cpp: 'C++',
  rust: 'Rust',
  ruby: 'Ruby',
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

/** Returns one self-contained file: styles, script, diagrams (as SVG) and data are all inline. */
export async function renderHtml(
  graph: AnalysisGraph,
  version: string,
  ai?: AiSummary,
): Promise<string> {
  const read = (file: string) => readFile(path.join(templatesDir, file), 'utf8')
  const [template, rawStyles, app] = await Promise.all([
    read('archmap-report.html'),
    read('styles.css'),
    read('app.js'),
  ])
  // Fonts are embedded so the report stays one file.
  const fontValues: Record<string, string> = {}
  for (const name of ['sans-400', 'sans-500', 'mono-400'])
    fontValues[`FONT_${name.replace('-', '_').toUpperCase()}`] = (
      await readFile(path.join(templatesDir, 'fonts', `${name}.woff2`))
    ).toString('base64')
  const styles = rawStyles.replace(
    /\{\{(\w+)\}\}/g,
    (match, key: string) => fontValues[key] ?? match,
  )

  const architecture = await layoutArchitecture(graph)
  const schemaSvg = await layoutSchema(graph)
  const system = await layoutSystem(graph)
  const gap = systemGap(graph)
  const { stats } = graph

  // The HTTP server is the main story when there is one, so it opens first.
  const httpFirst = [...graph.entryPoints].sort(
    (a, b) => Number(b.kind === 'http-route') - Number(a.kind === 'http-route'),
  )
  const flows = httpFirst.slice(0, MAX_FLOWS).map((entry) => {
    const { tree, reached } = importTree(graph, entry.fileId)
    return { id: entry.id, kind: entry.kind, label: entry.label, file: entry.fileId, reached, tree }
  })

  const languages = [...new Set(graph.files.map((file) => LANGUAGE_NAMES[file.language]))].sort()
  const summary = [
    plural(stats.fileCount, 'file'),
    plural(stats.lineCount, 'line'),
    plural(stats.moduleCount, 'module'),
    plural(stats.routeCount, 'route'),
    plural(stats.modelCount, 'model'),
    graph.unreadManifests.length
      ? `dependencies: ${dependencyStat(graph)}`
      : plural(stats.dependencyCount, 'dependency', 'dependencies'),
    languages.join(', '),
  ]
    .filter(Boolean)
    .join(' · ')

  const archMermaid = renderSystemArchitecture(graph)
  const schemaMermaid = renderErDiagram(graph)
  const archViews = architecture
    ? architecture.views
        .map(
          (view, index) =>
            `<div class="view" data-tests="${view.tests}" data-dir="${view.dir}"${index ? ' hidden' : ''}>${view.svg}</div>`,
        )
        .join('')
    : ''
  const report = {
    nodes: architecture?.nodes ?? {},
    edges: architecture?.views.map((view) => view.edges) ?? [],
    flows,
    mermaid: { arch: archMermaid?.source ?? null, schema: schemaMermaid?.source ?? null },
  }

  const values: Record<string, string> = {
    PROJECT_NAME: escapeHtml(graph.project.name),
    VERSION: escapeHtml(version),
    SUMMARY: escapeHtml(summary),
    ANALYSIS_TIME: escapeHtml(`${graph.project.analyzedAt.slice(0, 16).replace('T', ' ')} UTC`),
    ARCH_NOTE: escapeHtml(
      [architecture?.note, gap ? `System design is empty: ${gap}` : ''].filter(Boolean).join(' '),
    ),
    SYS_VIEWS: (system?.views ?? [])
      .map(
        (view) =>
          `<div class="view" data-dir="${view.dir}" data-dev="${view.dev ? 1 : 0}"${view.dir === 'LR' && !view.dev ? '' : ' hidden'}>${view.svg}</div>`,
      )
      .join(''),
    SYS_HIDDEN: system ? '' : ' hidden',
    SYS_DEV: graph.system.parts.some((part) => part.dev) ? '' : ' hidden',
    SYS_EMPTY: system ? '' : empty('System design is empty.', gap ?? ''),
    ARCH_VIEWS: archViews,
    ARCH_HIDDEN: architecture ? '' : ' hidden',
    ARCH_EMPTY: architecture
      ? ''
      : empty('No source files found.', 'archmap did not find files in a supported language.'),
    HAS_TESTS: architecture && architecture.views.length > 2 ? '' : ' hidden',
    SCHEMA_SVG: schemaSvg ?? '',
    SCHEMA_HIDDEN: schemaSvg ? '' : ' hidden',
    SCHEMA_EMPTY: schemaSvg
      ? ''
      : empty('No database models detected.', `This version reads ${nameList(ORM_NAMES)} models.`),
    API_EMPTY: graph.routes.length
      ? ''
      : empty('No API routes detected.', `This version reads ${nameList(FRAMEWORK_NAMES)} routes.`),
    API_HIDDEN: graph.routes.length ? '' : ' hidden',
    API_SUMMARY: escapeHtml(apiSummary(graph)),
    FLOW_EMPTY: flows.length
      ? ''
      : empty('No entry points found.', 'archmap could not tell where this code starts.'),
    FLOW_HIDDEN: flows.length ? '' : ' hidden',
    AI_CALLOUT: ai
      ? `<div class="ai"><b>AI summary</b> by ${escapeHtml(ai.provider)} (${escapeHtml(ai.model)}). It can be wrong.${summaryHtml(ai.text)}</div>`
      : '',
    DATA_SCRIPTS: [
      dataScript('__report', report),
      // Minified here; the Export JSON button pretty-prints it again.
      dataScript('__graph', JSON.parse(renderJson(graph))),
    ].join('\n'),
    STYLES: styles,
    SCRIPT_APP: inlineScript(app),
  }
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match)
}

function plural(count: number, noun: string, many = `${noun}s`): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? noun : many}`
}

function apiSummary(graph: AnalysisGraph): string {
  if (graph.routes.length === 0) return ''
  const resources = new Set(graph.routes.map(resourceOf))
  const frameworks = [...new Set(graph.routes.map((route) => route.framework))].sort()
  return `${plural(graph.routes.length, 'endpoint')} in ${plural(resources.size, 'resource group')}. Framework: ${frameworks.join(', ')}. "Not seen" means archmap found no auth or validation in the route definition, not that there is none.`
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
