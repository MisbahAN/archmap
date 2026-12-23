import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import type { ImportEdge } from '../graph/types.js'
import type { RawImport } from './imports.js'

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']
const BUILD_DIRS = ['dist/', 'build/', 'lib/']

interface PathConfig {
  baseDir: string
  paths: Record<string, string[]>
  hasBaseUrl: boolean
}

interface WorkspacePackage {
  dir: string
  entries: string[]
  bins: string[]
  exportsMap: Record<string, unknown>
}

type Json = Record<string, unknown>

/**
 * Resolves import specifiers to files in `fileIds`.
 * Bare package names are dependencies, not edges, so they resolve to null.
 * shortcut: tsconfig `extends` is followed for relative paths only, not packages.
 */
export async function createResolver(root: string, fileIds: Set<string>) {
  const packages = await loadWorkspacePackages(root)
  const dirToConfig = new Map<string, PathConfig | null>()

  async function configFor(dir: string): Promise<PathConfig | null> {
    if (dirToConfig.has(dir)) return dirToConfig.get(dir) ?? null
    let config: PathConfig | null = null
    for (const name of ['tsconfig.json', 'jsconfig.json']) {
      config = await readPathConfig(root, path.posix.join(dir, name), 0)
      if (config) break
    }
    if (!config && dir !== '.') config = await configFor(path.posix.dirname(dir))
    dirToConfig.set(dir, config)
    return config
  }

  function findFile(base: string): string | null {
    const normalized = path.posix.normalize(base)
    if (normalized.startsWith('..')) return null
    const jsSwap = /\.(m|c)?jsx?$/.test(normalized) ? normalized.replace(/\.(m|c)?jsx?$/, '') : null
    const candidates = [
      normalized,
      ...EXTENSIONS.map((ext) => normalized + ext),
      ...(jsSwap ? ['.ts', '.tsx'].map((ext) => jsSwap + ext) : []),
      ...EXTENSIONS.map((ext) => `${normalized}/index${ext}`),
    ]
    return candidates.find((candidate) => fileIds.has(candidate)) ?? null
  }

  function findInPackage(pkg: WorkspacePackage, subpath: string | null): string | null {
    const targets: string[] = []
    if (subpath === null) {
      targets.push(...pkg.entries, 'src/index', 'index')
    } else {
      const mapped = exportTarget(pkg.exportsMap[`./${subpath}`])
      if (mapped) targets.push(mapped)
      targets.push(subpath, `src/${subpath}`)
    }
    for (const target of targets) {
      const clean = target.replace(/^\.\//, '')
      const source = BUILD_DIRS.find((dir) => clean.startsWith(dir))
      const options = source ? [`src/${clean.slice(source.length)}`, clean] : [clean]
      for (const option of options) {
        const found = findFile(path.posix.join(pkg.dir, option))
        if (found) return found
      }
    }
    return null
  }

  async function resolveOne(from: string, specifier: string): Promise<string | null> {
    const fromDir = path.posix.dirname(from)
    if (specifier.startsWith('.')) return findFile(path.posix.join(fromDir, specifier))

    const config = await configFor(fromDir)
    if (config) {
      for (const [pattern, targets] of Object.entries(config.paths)) {
        const star = matchPattern(pattern, specifier)
        if (star === null) continue
        for (const target of targets) {
          const found = findFile(path.posix.join(config.baseDir, target.replace('*', star)))
          if (found) return found
        }
      }
      if (config.hasBaseUrl) {
        const found = findFile(path.posix.join(config.baseDir, specifier))
        if (found) return found
      }
    }

    for (const pkg of packages) {
      if (specifier === pkg.name) return findInPackage(pkg, null)
      if (specifier.startsWith(`${pkg.name}/`)) {
        return findInPackage(pkg, specifier.slice(pkg.name.length + 1))
      }
    }
    return null
  }

  /** Source file each workspace package exposes as its main entry or `bin`. */
  function packageEntries(): Array<{
    fileId: string
    kind: 'lib-main' | 'cli-main'
    label: string
  }> {
    const entries: Array<{ fileId: string; kind: 'lib-main' | 'cli-main'; label: string }> = []
    for (const pkg of packages) {
      const main = findInPackage(pkg, null)
      if (main) entries.push({ fileId: main, kind: 'lib-main', label: pkg.name })
      for (const bin of pkg.bins) {
        const found = findInPackage({ ...pkg, entries: [bin] }, null)
        if (found) entries.push({ fileId: found, kind: 'cli-main', label: pkg.name })
      }
    }
    return entries
  }

  async function resolveImports(fileToImports: Map<string, RawImport[]>): Promise<ImportEdge[]> {
    const edgeKeyToEdge = new Map<string, ImportEdge>()
    for (const [from, imports] of [...fileToImports].sort(([a], [b]) => (a < b ? -1 : 1))) {
      for (const { specifier, kind } of imports) {
        const to = await resolveOne(from, specifier)
        if (to && to !== from) edgeKeyToEdge.set(`${from}\0${to}\0${kind}`, { from, to, kind })
      }
    }
    return [...edgeKeyToEdge.values()].sort(
      (a, b) =>
        a.from.localeCompare(b.from) || a.to.localeCompare(b.to) || a.kind.localeCompare(b.kind),
    )
  }

  return { resolveImports, packageEntries }
}

function matchPattern(pattern: string, specifier: string): string | null {
  const star = pattern.indexOf('*')
  if (star === -1) return pattern === specifier ? '' : null
  const prefix = pattern.slice(0, star)
  const suffix = pattern.slice(star + 1)
  if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) return null
  if (specifier.length < prefix.length + suffix.length) return null
  return specifier.slice(prefix.length, specifier.length - suffix.length)
}

function exportTarget(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (value === null || typeof value !== 'object') return null
  for (const key of ['import', 'default', 'require']) {
    const nested = exportTarget((value as Json)[key])
    if (nested) return nested
  }
  return null
}

async function readJson(root: string, relPath: string, jsonc = false): Promise<Json | null> {
  try {
    const text = await readFile(path.join(root, relPath), 'utf8')
    const parsed: unknown = JSON.parse(jsonc ? stripJsonc(text) : text)
    return parsed !== null && typeof parsed === 'object' ? (parsed as Json) : null
  } catch {
    return null
  }
}

/** Removes comments and trailing commas outside of strings. */
function stripJsonc(text: string): string {
  let out = ''
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      out += char
      if (char === '\\') out += text[++i] ?? ''
      else if (char === '"') inString = false
    } else if (char === '"') {
      inString = true
      out += char
    } else if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      out += '\n'
    } else if (char === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2)
      if (i === -1) break
      i++
    } else {
      out += char
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1')
}

async function readPathConfig(
  root: string,
  file: string,
  depth: number,
): Promise<PathConfig | null> {
  const json = await readJson(root, file, true)
  if (!json) return null
  const dir = path.posix.dirname(file)
  const options = (json.compilerOptions ?? {}) as Json

  let inherited: PathConfig | null = null
  if (typeof json.extends === 'string' && json.extends.startsWith('.') && depth < 5) {
    const parent = path.posix.join(dir, json.extends)
    inherited = await readPathConfig(
      root,
      parent.endsWith('.json') ? parent : `${parent}.json`,
      depth + 1,
    )
  }

  const hasOwnBaseUrl = typeof options.baseUrl === 'string'
  const ownPaths = (options.paths ?? null) as Record<string, string[]> | null
  if (!hasOwnBaseUrl && !ownPaths) return inherited

  const baseDir = hasOwnBaseUrl
    ? path.posix.join(dir, options.baseUrl as string)
    : (inherited?.baseDir ?? dir)
  return {
    baseDir,
    paths: ownPaths ?? inherited?.paths ?? {},
    hasBaseUrl: hasOwnBaseUrl || (inherited?.hasBaseUrl ?? false),
  }
}

async function loadWorkspacePackages(
  root: string,
): Promise<Array<WorkspacePackage & { name: string }>> {
  const manifests = await globby('**/package.json', {
    cwd: root,
    gitignore: true,
    ignore: ['**/node_modules/**', '**/dist/**'],
  })
  const packages: Array<WorkspacePackage & { name: string }> = []
  for (const manifest of manifests.sort()) {
    const json = await readJson(root, manifest)
    if (!json || typeof json.name !== 'string') continue
    const exportsField = json.exports
    const exportsMap =
      exportsField !== null && typeof exportsField === 'object' ? (exportsField as Json) : {}
    const entries = [
      exportTarget(exportsMap['.'] ?? (typeof exportsField === 'string' ? exportsField : null)),
      typeof json.module === 'string' ? json.module : null,
      typeof json.main === 'string' ? json.main : null,
    ].filter((entry): entry is string => entry !== null)
    const bin = json.bin
    const bins =
      typeof bin === 'string'
        ? [bin]
        : bin !== null && typeof bin === 'object'
          ? Object.values(bin as Json).filter((value): value is string => typeof value === 'string')
          : []
    packages.push({ name: json.name, dir: path.posix.dirname(manifest), entries, bins, exportsMap })
  }
  // Longest name first so `@a/b-core` is not shadowed by `@a/b`.
  return packages.sort((a, b) => b.name.length - a.name.length)
}
