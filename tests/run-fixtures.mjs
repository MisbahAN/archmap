// Builds the graph of every fixture project and compares it with its checked-in expected.json.
// Run after `pnpm build`. `--update` rewrites the expected files; review the diff before committing.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { buildGraph, renderJson } from '../packages/core/dist/index.js'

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
process.exit(failed ? 1 : 0)
