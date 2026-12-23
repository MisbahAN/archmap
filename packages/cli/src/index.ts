import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildGraph, renderHtml, renderJson, renderMarkdown } from '@archmap/core'

const HELP = `archmap: map a codebase into an HTML report, archmap.md and a JSON graph.

Usage: archmap [path] [--out <dir>]

  path         project to scan (default: current directory)
  --out <dir>  where to write the three files (default: the project root)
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
      help: { type: 'boolean' },
      version: { type: 'boolean' },
    },
  })
  const version = await readVersion()
  if (values.help) return console.log(HELP)
  if (values.version) return console.log(version)

  const root = path.resolve(positionals[0] ?? '.')
  if (!(await stat(root).catch(() => null))?.isDirectory())
    throw new Error(`${root} is not a directory`)
  const outDir = path.resolve(values.out ?? root)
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

main().catch((error: unknown) => {
  console.error(`archmap: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
