// The CLI bundles core, so core's runtime files must sit next to the CLI build too.
import { cpSync } from 'node:fs'
import path from 'node:path'

const core = path.resolve(import.meta.dirname, '../../core')
const cli = path.resolve(import.meta.dirname, '..')
for (const dir of ['wasm', 'templates']) {
  cpSync(path.join(core, dir), path.join(cli, dir), { recursive: true })
}
