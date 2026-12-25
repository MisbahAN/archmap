// Packs the CLI, installs the tarball in an empty folder and runs it on a fixture.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const shell = process.platform === 'win32'
const run = (command, args, cwd) =>
  execFileSync(command, args, {
    cwd,
    shell,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })

const work = mkdtempSync(path.join(tmpdir(), 'archmap-pack-'))
const packDir = path.join(work, 'pack')
const installDir = path.join(work, 'install')
const outDir = path.join(work, 'out')
mkdirSync(packDir)
mkdirSync(installDir)

run('pnpm', ['pack', '--pack-destination', packDir], path.join(root, 'packages/cli'))
const tarball = path.join(packDir, readdirSync(packDir).find((name) => name.endsWith('.tgz')) ?? '')
run('npm', ['init', '-y'], installDir)
run('npm', ['install', '--no-audit', '--no-fund', tarball], installDir)

const fixture = path.join(root, 'tests/fixtures/ts-routes')
const bin = path.join(installDir, 'node_modules/.bin/archmap')
console.log(run(bin, [fixture, '--out', outDir], installDir))

for (const name of ['archmap-report.html', 'archmap.md', 'archmap-report.json']) {
  const file = path.join(outDir, name)
  if (!existsSync(file) || statSync(file).size === 0) throw new Error(`missing output: ${name}`)
}
const graph = JSON.parse(readFileSync(path.join(outDir, 'archmap-report.json'), 'utf8'))
if (graph.stats.routeCount !== 14)
  throw new Error(`expected 14 routes, got ${graph.stats.routeCount}`)
const html = readFileSync(path.join(outDir, 'archmap-report.html'), 'utf8')
if (!html.includes('<svg class="arch"') || /\{\{[A-Z_]+\}\}/.test(html))
  throw new Error('report is not fully rendered')
console.log('pack smoke test ok')
