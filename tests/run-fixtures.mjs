// Builds the graph of every fixture project and compares it with its checked-in expected.json.
// Run after `pnpm build`. `--update` rewrites the expected files; review the diff before committing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildGraph, renderHtml, renderJson } from '../packages/core/dist/index.js'
import { checkLayout, denseGraph } from './layout-check.mjs'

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
for (const name of readdirSync(fixturesDir).sort())
  layoutProblems.push(...(await checkLayout(await buildGraph(path.join(fixturesDir, name)), name)))
if (layoutProblems.length) {
  console.log(`FAILED  arrows cross boxes:\n${layoutProblems.join('\n')}`)
  failed++
} else console.log('ok      no arrow crosses an unrelated box')
process.exit(failed ? 1 : 0)
