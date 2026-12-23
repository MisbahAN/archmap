import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { DependencySpec, Warning } from '../graph/types.js'

type PackageJson = Record<string, unknown>

const PROD_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies']

async function readPackageJson(
  root: string,
): Promise<{ json: PackageJson | null; warnings: Warning[] }> {
  let text: string
  try {
    text = await readFile(path.join(root, 'package.json'), 'utf8')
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
    warnings: [{ file: 'package.json', kind: 'parse-error', message: 'invalid package.json' }],
  }
}

function versionsOf(json: PackageJson, field: string): Array<[string, string]> {
  const value = json[field]
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  )
}

/** Prod fields win over devDependencies when a package is in both. */
export async function extractDependencies(
  root: string,
): Promise<{ dependencies: DependencySpec[]; warnings: Warning[] }> {
  const { json, warnings } = await readPackageJson(root)
  if (!json) return { dependencies: [], warnings }

  const nameToSpec = new Map<string, DependencySpec>()
  for (const [name, version] of versionsOf(json, 'devDependencies')) {
    nameToSpec.set(name, { name, version, dev: true })
  }
  for (const field of PROD_FIELDS) {
    for (const [name, version] of versionsOf(json, field)) {
      nameToSpec.set(name, { name, version, dev: false })
    }
  }
  const dependencies = [...nameToSpec.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
  return { dependencies, warnings }
}

export async function extractProjectName(root: string): Promise<string> {
  const { json } = await readPackageJson(root)
  const name = json?.name
  return typeof name === 'string' && name ? name : path.basename(path.resolve(root))
}
