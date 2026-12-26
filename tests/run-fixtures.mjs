// Builds the graph of every fixture project and compares it with its checked-in expected.json.
// Run after `pnpm build`. `--update` rewrites the expected files; review the diff before committing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildGraph, renderHtml, renderJson } from '../packages/core/dist/index.js'
import { checkLayout, denseGraph, denseSystem } from './layout-check.mjs'

const fixturesDir = path.resolve(import.meta.dirname, 'fixtures')
const update = process.argv.includes('--update')
let failed = 0

for (const name of readdirSync(fixturesDir).sort()) {
  const dir = path.join(fixturesDir, name)
  if (!existsSync(path.join(dir, 'expected.json')) && !update) continue
  const graph = await buildGraph(dir)
  // The root path and timestamp differ per machine and per run.
  const actual = renderJson({
    ...graph,
    project: { ...graph.project, root: '<root>', analyzedAt: '<time>' },
  })
  const expectedPath = path.join(dir, 'expected.json')
  if (update) {
    writeFileSync(expectedPath, actual)
    console.log(`updated ${name}`)
  } else if (readFileSync(expectedPath, 'utf8').replace(/\r\n/g, '\n') === actual) {
    console.log(`ok      ${name}`)
  } else {
    console.log(
      `FAILED  ${name} (run \`node tests/run-fixtures.mjs --update\` and review the diff)`,
    )
    failed++
  }
}
// Hand-written expectations for the system design view. Parts and arrows are compared by name.
for (const name of readdirSync(fixturesDir).sort()) {
  const expectedPath = path.join(fixturesDir, name, 'expected-system.json')
  if (!existsSync(expectedPath)) continue
  const { system } = await buildGraph(path.join(fixturesDir, name))
  const partToName = new Map(system.parts.map((part) => [part.id, part.name]))
  const actual = {
    parts: system.parts.map(({ name, kind, tech, addedByYou, dev }) => ({
      name,
      kind,
      ...(tech && { tech }),
      ...(addedByYou && { addedByYou }),
      ...(dev && { dev }),
    })),
    links: system.links.map((link) => ({
      from: partToName.get(link.from),
      to: partToName.get(link.to),
      label: link.label,
      certainty: link.certainty,
      proof: link.evidence.map((item) => `${item.file}:${item.line}`),
      ...(link.reason && { reason: link.reason }),
      ...(link.dev && { dev: true }),
      ...(link.addedByYou && { addedByYou: true }),
    })),
  }
  const key = (item) => JSON.stringify(item, Object.keys(item).sort())
  const sorted = (list) => [...list].sort((a, b) => (key(a) < key(b) ? -1 : 1))
  const expected = JSON.parse(readFileSync(expectedPath, 'utf8'))
  const [wantParts, gotParts] = [sorted(expected.parts).map(key), sorted(actual.parts).map(key)]
  const [wantLinks, gotLinks] = [sorted(expected.links).map(key), sorted(actual.links).map(key)]
  const diff = [
    ...wantParts.filter((item) => !gotParts.includes(item)).map((item) => `  missing part ${item}`),
    ...gotParts.filter((item) => !wantParts.includes(item)).map((item) => `  extra part   ${item}`),
    ...wantLinks.filter((item) => !gotLinks.includes(item)).map((item) => `  missing link ${item}`),
    ...gotLinks.filter((item) => !wantLinks.includes(item)).map((item) => `  extra link   ${item}`),
  ]
  if (diff.length) {
    console.log(`FAILED  system design of ${name}\n${diff.join('\n')}`)
    failed++
  } else console.log(`ok      system design of ${name}`)
}
// Framework repos mention Redis and MongoDB in examples, tests, regexes and lists. None of that is a part.
for (const name of readdirSync(fixturesDir).filter((dir) => dir.startsWith('system-none-'))) {
  const graph = await buildGraph(path.join(fixturesDir, name))
  const html = await renderHtml(graph, '0')
  if (graph.system.parts.length < 2 && html.includes('System design is empty'))
    console.log(`ok      ${name} explains the empty system design`)
  else {
    console.log(`FAILED  ${name} should have fewer than two parts and say why`)
    failed++
  }
}
// archmap itself calls two AI providers and nothing else.
{
  const { system } = await buildGraph(path.resolve(import.meta.dirname, '..'))
  const found = system.parts.filter((part) => part.kind !== 'worker').map((part) => part.name)
  if (found.sort().join() === 'Anthropic,OpenAI')
    console.log('ok      archmap shows only its AI providers')
  else {
    console.log(`FAILED  archmap shows ${found.join(', ')}`)
    failed++
  }
}
// Passwords and connection strings in the fixtures must never reach the graph or the report.
for (const name of ['system-voting', 'system-eshop']) {
  const graph = await buildGraph(path.join(fixturesDir, name))
  const output = renderJson(graph) + (await renderHtml(graph, '0'))
  const leaked = ['hunter2secret', 'pg-secret-value-123', 'someThingComplicated'].filter((secret) =>
    output.includes(secret),
  )
  if (leaked.length) {
    console.log(`FAILED  ${name} leaks ${leaked.join(', ')}`)
    failed++
  } else console.log(`ok      ${name} keeps secrets out`)
}
// The report is laid out in Node, so the same graph must give the same bytes.
const sample = await buildGraph(path.join(fixturesDir, 'go-api'))
const [first, second] = [await renderHtml(sample, '0'), await renderHtml(sample, '0')]
if (first === second && first.includes('<svg class="arch"'))
  console.log('ok      report layout is deterministic')
else {
  console.log('FAILED  report layout is not deterministic')
  failed++
}
const layoutProblems = await checkLayout(denseGraph(), 'dense graph')
layoutProblems.push(...(await checkLayout(denseSystem(), 'dense system')))
for (const name of readdirSync(fixturesDir).sort())
  layoutProblems.push(...(await checkLayout(await buildGraph(path.join(fixturesDir, name)), name)))
if (layoutProblems.length) {
  console.log(`FAILED  arrows cross boxes:\n${layoutProblems.join('\n')}`)
  failed++
} else console.log('ok      no arrow crosses an unrelated box')
process.exit(failed ? 1 : 0)
