// Diffs two fixtures with known contents and checks the headline numbers.
import path from 'node:path'
import { buildGraph, diffGraphs, isEmptyDiff } from '../packages/core/dist/index.js'

const fixtures = path.resolve(import.meta.dirname, 'fixtures')
const models = await buildGraph(path.join(fixtures, 'ts-models'))
const routes = await buildGraph(path.join(fixtures, 'ts-routes'))

const same = diffGraphs(models, models)
if (!isEmptyDiff(same)) throw new Error('a graph differs from itself')

const diff = diffGraphs(models, routes)
if (diff.routes.added.length !== 14)
  throw new Error(`expected 14 routes added, got ${diff.routes.added.length}`)
if (diff.models.removed.length !== 7)
  throw new Error(`expected 7 models removed, got ${diff.models.removed.length}`)
console.log('diff smoke test ok')
