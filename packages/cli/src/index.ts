import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import {
  type AnalysisGraph,
  buildGraph,
  diffGraphs,
  isEmptyDiff,
  renderDiffMarkdown,
  renderHtml,
  renderJson,
  renderMarkdown,
} from '@archmap/core'

const HELP = `archmap: map a codebase into an HTML report, archmap.md and a JSON graph.

Usage: archmap [path] [--out <dir>]
       archmap snapshot [path] [--name <name>]
       archmap diff [path] [--from <snapshot> | --against <dir>] [--out <dir>]

  path         project to scan (default: current directory)
  --out <dir>  where to write the three files (default: the project root)
  snapshot     save the current graph to .archmap/snapshots/
  diff         compare a snapshot (default: the latest) or another folder
               (--against) with the code now, write archmap-diff.md
  --version    print the version
  --help       print this help
`

async function readVersion(): Promise<string> {
  const packageUrl = new URL('../package.json', import.meta.url)
  const pkg: { version: string } = JSON.parse(await readFile(packageUrl, 'utf8'))
  return pkg.version
}

/** OSC 8 hyperlink; terminals without support show the plain text. */
function link(target: string): string {
  const url = pathToFileURL(target).href
  return `\u001B]8;;${url}\u0007${target}\u001B]8;;\u0007`
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      name: { type: 'string' },
      from: { type: 'string' },
      against: { type: 'string' },
      help: { type: 'boolean' },
      version: { type: 'boolean' },
    },
  })
  const version = await readVersion()
  if (values.help) return console.log(HELP)
  if (values.version) return console.log(version)

  const command = ['snapshot', 'diff'].includes(positionals[0] ?? '')
    ? positionals.shift()
    : 'analyze'
  const root = path.resolve(positionals[0] ?? '.')
  if (!(await stat(root).catch(() => null))?.isDirectory())
    throw new Error(`${root} is not a directory`)
  const outDir = path.resolve(values.out ?? root)
  if (command === 'snapshot') return snapshot(root, values.name)
  if (command === 'diff') return diff(root, outDir, values.from, values.against)
  const started = performance.now()
  const graph = await buildGraph(root)
  const seconds = ((performance.now() - started) / 1000).toFixed(1)

  await mkdir(outDir, { recursive: true })
  const outputs = [
    ['archmap-report.html', await renderHtml(graph, version)],
    ['archmap.md', renderMarkdown(graph, version)],
    ['archmap-report.json', renderJson(graph)],
  ] as const
  for (const [name, content] of outputs) await writeFile(path.join(outDir, name), content)

  const { stats } = graph
  console.log(`Scanned ${root}`)
  console.log(
    `${stats.fileCount} files, ${stats.lineCount} lines, ${stats.moduleCount} modules, ${stats.routeCount} routes, ${stats.modelCount} models in ${seconds}s`,
  )
  if (graph.warnings.length > 0)
    console.log(`${graph.warnings.length} warnings, listed in archmap-report.json`)
  for (const [name] of outputs) console.log(`  ${link(path.join(outDir, name))}`)
}

const snapshotsDir = (root: string) => path.join(root, '.archmap', 'snapshots')

async function snapshot(root: string, name?: string): Promise<void> {
  const graph = await buildGraph(root)
  const label = (name ?? graph.project.analyzedAt.replace(/[:.]/g, '-')).replace(/[^\w.-]/g, '_')
  const file = path.join(snapshotsDir(root), `${label}.json`)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, renderJson(graph))
  console.log(
    `Saved ${graph.stats.fileCount} files, ${graph.stats.moduleCount} modules to ${link(file)}`,
  )
}

async function diff(root: string, outDir: string, from?: string, against?: string): Promise<void> {
  const dir = snapshotsDir(root)
  const names = (await readdir(dir).catch(() => [])).filter((name) => name.endsWith('.json')).sort()
  const chosen = from ? `${from.replace(/\.json$/, '')}.json` : names.at(-1)
  if (!against && (!chosen || !names.includes(chosen)))
    throw new Error(
      from
        ? `no snapshot named ${from} in ${dir}`
        : `no snapshots in ${dir}; run "archmap snapshot" first`,
    )
  const before: AnalysisGraph = against
    ? await buildGraph(path.resolve(against))
    : JSON.parse(await readFile(path.join(dir, chosen ?? ''), 'utf8'))
  const after = await buildGraph(root)
  const file = path.join(outDir, 'archmap-diff.md')
  await mkdir(outDir, { recursive: true })
  await writeFile(file, renderDiffMarkdown(before, after))

  const changes = diffGraphs(before, after)
  console.log(`Compared ${against ?? chosen} with the code now`)
  console.log(
    isEmptyDiff(changes)
      ? 'No architectural changes'
      : `${changes.files.added.length} files added, ${changes.files.removed.length} removed, ${changes.routes.added.length + changes.routes.removed.length} route changes, ${changes.models.added.length + changes.models.removed.length + changes.models.changed.length} model changes`,
  )
  console.log(`  ${link(file)}`)
}

main().catch((error: unknown) => {
  console.error(`archmap: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
