import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import type { DependencySpec, Warning } from '../graph/types.js'
import { IGNORED } from '../walker.js'

type PackageJson = Record<string, unknown>

// Package files of other ecosystems. archmap lists them as "not read" instead of reporting zero dependencies.
const UNREAD_MANIFESTS = [
  'pyproject.toml',
  'setup.py',
  'Pipfile',
  'Cargo.toml',
  'Gemfile',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'vcpkg.json',
  'conanfile.txt',
]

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

/** .NET: `<PackageVersion>` in Directory.Packages.props and `<PackageReference>` in project files. */
function dotnetPackages(text: string): Array<[string, string]> {
  const packages: Array<[string, string]> = []
  for (const tag of text.matchAll(/<Package(?:Version|Reference)\b([^>]*)>/g)) {
    const attributes = tag[1] ?? ''
    const name = /\b(?:Include|Update)="([^"]+)"/.exec(attributes)?.[1]
    const version = /\bVersion="([^"]*)"/.exec(attributes)?.[1] ?? ''
    if (name) packages.push([name, version])
  }
  return packages
}

// shortcut: one package per line, so `-r` includes, URLs and `;` markers are skipped or cut, upgrade if users need pip's full syntax.
function requirementsPackages(text: string): Array<[string, string]> {
  const packages: Array<[string, string]> = []
  for (const raw of text.split('\n')) {
    const line = raw.split(/\s#/)[0]?.split(';')[0]?.trim() ?? ''
    if (!line || line.startsWith('#') || line.startsWith('-')) continue
    const match = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*(.*)$/.exec(line)
    if (match?.[1]) packages.push([match[1], match[2] ?? ''])
  }
  return packages
}

/** Reads every package.json, go.mod, requirements.txt, .csproj and Directory.Packages.props outside ignored folders. Prod wins over dev; the first file in path order wins a version. */
export async function extractDependencies(root: string): Promise<{
  dependencies: DependencySpec[]
  unreadManifests: string[]
  warnings: Warning[]
}> {
  const manifests = (
    await globby(
      [
        '**/package.json',
        '**/go.mod',
        '**/requirements.txt',
        '**/*.csproj',
        '**/Directory.Packages.props',
      ],
      {
        cwd: root,
        gitignore: true,
        ignore: IGNORED,
      },
    )
  ).sort()

  const nameToSpec = new Map<string, DependencySpec>()
  const warnings: Warning[] = []
  const add = (name: string, version: string, dev: boolean) => {
    const known = nameToSpec.get(name)
    if (!known || (known.dev && !dev)) nameToSpec.set(name, { name, version, dev })
  }
  for (const file of manifests) {
    if (file.endsWith('.csproj') || file.endsWith('.props')) {
      const text = await readFile(path.join(root, file), 'utf8').catch(() => '')
      for (const [name, version] of dotnetPackages(text)) {
        // A project file without a version takes it from Directory.Packages.props.
        if (version || !nameToSpec.has(name)) add(name, version, false)
      }
      continue
    }
    if (file.endsWith('requirements.txt')) {
      const text = await readFile(path.join(root, file), 'utf8').catch(() => '')
      for (const [name, version] of requirementsPackages(text)) add(name, version, false)
      continue
    }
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
  const unreadManifests = (
    await globby(
      UNREAD_MANIFESTS.map((name) => `**/${name}`),
      { cwd: root, gitignore: true, ignore: IGNORED },
    )
  ).sort()
  return { dependencies, unreadManifests, warnings }
}

export async function extractProjectName(root: string): Promise<string> {
  const { json } = await readPackageJson(root)
  const name = json?.name
  return typeof name === 'string' && name ? name : path.basename(path.resolve(root))
}
