import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { text } from 'node:stream/consumers'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import {
  type AiSummary,
  type AnalysisGraph,
  askModel,
  buildGraph,
  type ChatMessage,
  chatSystem,
  defaultConfigPath,
  diffGraphs,
  isEmptyDiff,
  type ModelConfig,
  needsKey,
  PROVIDERS,
  type Provider,
  renderDiffMarkdown,
  renderHtml,
  renderJson,
  renderMarkdown,
  requireKey,
  resolveModel,
  SUMMARY_SYSTEM,
  saveKey,
  summaryRequest,
} from '@archmap/core'

const HELP = `archmap: map a codebase into an HTML report, archmap.md and a JSON graph.

Usage: archmap [path] [--out <dir>] [--ai]
       archmap chat [path]
       archmap config set-key <claude|openai>
       archmap snapshot [path] [--name <name>]
       archmap diff [path] [--from <snapshot> | --against <dir>] [--out <dir>]

  path         project to scan (default: current directory)
  --out <dir>  where to write the three files (default: the project root)
  --ai         add an AI summary to archmap.md and the report
  chat         ask questions about the project in the terminal
  config       set-key saves an API key to ~/.archmap/config.json (mode 600)
  --provider   claude (default), openai or ollama
  --model      model name (default: a current one; Ollama: your first installed model)
  snapshot     save the current graph to .archmap/snapshots/
  diff         compare a snapshot (default: the latest) or another folder
               (--against) with the code now, write archmap-diff.md
  --version    print the version
  --help       print this help

--ai and chat send archmap.md (the project's structure and file paths, no source
code) to the provider. Keys come from ANTHROPIC_API_KEY or OPENAI_API_KEY first,
then the config file. Ollama runs on this machine and needs no key.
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
      ai: { type: 'boolean' },
      provider: { type: 'string' },
      model: { type: 'string' },
      help: { type: 'boolean' },
      version: { type: 'boolean' },
    },
  })
  const version = await readVersion()
  if (values.help) return console.log(HELP)
  if (values.version) return console.log(version)

  const command = ['snapshot', 'diff', 'chat', 'config'].includes(positionals[0] ?? '')
    ? positionals.shift()
    : 'analyze'
  if (command === 'config') return config(positionals)
  const root = path.resolve(positionals[0] ?? '.')
  if (!(await stat(root).catch(() => null))?.isDirectory())
    throw new Error(`${root} is not a directory`)
  const outDir = path.resolve(values.out ?? root)
  if (command === 'snapshot') return snapshot(root, values.name)
  if (command === 'diff') return diff(root, outDir, values.from, values.against)
  const model = values.ai || command === 'chat' ? await modelConfig(values) : undefined
  if (command === 'chat' && model) return chat(root, version, model)
  const started = performance.now()
  const graph = await buildGraph(root)
  const seconds = ((performance.now() - started) / 1000).toFixed(1)

  let ai: AiSummary | undefined
  let aiError: unknown
  if (model) {
    try {
      ai = await summarize(model, renderMarkdown(graph, version))
    } catch (error) {
      aiError = error
    }
  }

  await mkdir(outDir, { recursive: true })
  const outputs = [
    ['archmap-report.html', await renderHtml(graph, version, ai)],
    ['archmap.md', renderMarkdown(graph, version, ai)],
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
  // The files are already written; a failed summary must not lose them.
  if (aiError) throw aiError
}

type ChosenModel = ModelConfig & { model: string }

async function modelConfig(values: { provider?: string; model?: string }): Promise<ChosenModel> {
  const provider = values.provider ?? 'claude'
  if (!(PROVIDERS as readonly string[]).includes(provider))
    throw new Error(`unknown provider ${provider}; use ${PROVIDERS.join(', ')}`)
  const typed = provider as Provider
  const apiKey = needsKey(typed) ? await requireKey(typed) : undefined
  const config: ModelConfig = { provider: typed, model: values.model, apiKey }
  return { ...config, model: await resolveModel(config) }
}

const sendNotice = (model: ChosenModel) =>
  console.log(
    `Sending archmap.md (structure and file paths, no source code) to ${model.provider} (${model.model})`,
  )

async function summarize(model: ChosenModel, markdown: string): Promise<AiSummary> {
  sendNotice(model)
  const reply = await askModel(model, SUMMARY_SYSTEM, [
    { role: 'user', content: summaryRequest(markdown) },
  ])
  return { text: reply.trim(), provider: model.provider, model: model.model }
}

async function chat(root: string, version: string, model: ChosenModel): Promise<void> {
  const system = chatSystem(renderMarkdown(await buildGraph(root), version))
  sendNotice(model)
  console.log('Ask about the project. Type "exit" or press Ctrl-D to leave.')
  const history: ChatMessage[] = []
  const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' })
  let open = true
  lines.on('close', () => {
    open = false
  })
  lines.prompt()
  for await (const line of lines) {
    const question = line.trim()
    if (question === 'exit') break
    if (question) {
      history.push({ role: 'user', content: question })
      try {
        const answer = await askModel(model, system, history)
        history.push({ role: 'assistant', content: answer })
        console.log(`\n${answer.trim()}\n`)
      } catch (error) {
        history.pop()
        console.error(`archmap: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (open) lines.prompt()
  }
}

/** The key is read from a hidden prompt or stdin, never from an argument. */
async function readSecret(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) return (await text(process.stdin)).trim()
  const lines = createInterface({
    input: process.stdin,
    output: new Writable({ write: (_chunk, _encoding, done) => done() }),
    terminal: true,
  })
  process.stdout.write(prompt)
  const answer = await lines.question('')
  lines.close()
  process.stdout.write('\n')
  return answer.trim()
}

async function config([action, provider]: string[]): Promise<void> {
  if (action !== 'set-key' || !provider || !needsKey(provider as Provider))
    throw new Error('usage: archmap config set-key <claude|openai>')
  const key = await readSecret(`${provider} API key: `)
  if (!key) throw new Error('no key entered')
  await saveKey(provider as 'claude' | 'openai', key)
  console.log(`Saved the ${provider} key to ${defaultConfigPath()} (mode 600)`)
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
