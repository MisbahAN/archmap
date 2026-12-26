// The bundled core reads its grammars and report template from next to the build.
import { copyFileSync, cpSync } from 'node:fs'
import path from 'node:path'

const core = path.resolve(import.meta.dirname, '../../core')
const extension = path.resolve(import.meta.dirname, '..')
for (const dir of ['wasm', 'templates']) {
  cpSync(path.join(core, dir), path.join(extension, dir), { recursive: true })
}
// The license comes from the repo root, like the CLI's.
copyFileSync(path.resolve(extension, '../../LICENSE'), path.join(extension, 'LICENSE'))
