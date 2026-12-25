import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import type { DependencySpec, Warning } from '../graph/types.js'
import { IGNORED } from '../walker.js'

type PackageJson = Record<string, unknown>

const PROD_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies']

async function readPackageJson(
  root: string,
  file = 'package.json',
): Promise<{ json: PackageJson | null; warnings: Warning[] }> {
  let text: string
  try {
    text = await readFile(path.join(root, file), 'utf8')
  } catch {
    return { json: null, warnings: [] }
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { json: parsed as PackageJson, warnings: [] }
    }
  } catch {
    // reported below
  }
  return {
    json: null,
    warnings: [{ file, kind: 'parse-error', message: `invalid ${file}` }],
  }
}

function versionsOf(json: PackageJson, field: string): Array<[string, string]> {
  const value = json[field]
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
}

// shortcut: Go `// indirect` requires are skipped and `replace` is ignored, upgrade if users need the full module graph.
function goModRequires(text: string): Array<[string, string]> {
  const requires: Array<[string, string]> = []
  const addRequire = (entry: string) => {
    const [name, version] = entry.split(/\s+/)
    if (name && version) requires.push([name, version])
  }
  let inBlock = false
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.includes('// indirect')) continue
    if (inBlock) {
      if (line === ')') inBlock = false
      else addRequire(line)
    } else if (line === 'require (') inBlock = true
    else if (line.startsWith('require ')) addRequire(line.slice('require '.length))
  }
  return requires
}

/** Reads every package.json and go.mod outside ignored folders. Prod wins over dev; the first file in path order wins a version. */
export async function extractDependencies(
  root: string,
): Promise<{ dependencies: DependencySpec[]; warnings: Warning[] }> {
  const manifests = (
    await globby(['**/package.json', '**/go.mod'], {
      cwd: root,
      gitignore: true,
      ignore: IGNORED,
    })
  ).sort()

  const nameToSpec = new Map<string, DependencySpec>()
  const warnings: Warning[] = []
  const add = (name: string, version: string, dev: boolean) => {
    const known = nameToSpec.get(name)
    if (!known || (known.dev && !dev)) nameToSpec.set(name, { name, version, dev })
  }
  for (const file of manifests) {
    if (file.endsWith('go.mod')) {
      const text = await readFile(path.join(root, file), 'utf8').catch(() => '')
      for (const [name, version] of goModRequires(text)) add(name, version, false)
      continue
    }
    const { json, warnings: fileWarnings } = await readPackageJson(root, file)
    warnings.push(...fileWarnings)
    if (!json) continue
    for (const [name, version] of versionsOf(json, 'devDependencies')) add(name, version, true)
    for (const field of PROD_FIELDS)
      for (const [name, version] of versionsOf(json, field)) add(name, version, false)
  }
  const dependencies = [...nameToSpec.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
  return { dependencies, warnings }
}

export async function extractProjectName(root: string): Promise<string> {
  const { json } = await readPackageJson(root)
  const name = json?.name
  return typeof name === 'string' && name ? name : path.basename(path.resolve(root))
}
