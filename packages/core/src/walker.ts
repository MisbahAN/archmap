import { stat } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import type { Language, Warning } from './graph/types.js'

export interface DiscoveredFile {
  path: string
  language: Language
  size: number
}

const MAX_FILE_BYTES = 1024 * 1024

const extensionToLanguage: Record<string, Language> = {
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.py': 'python',
  '.go': 'go',
  '.java': 'java',
  '.cs': 'csharp',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.h': 'cpp',
  '.rs': 'rust',
  '.rb': 'ruby',
}

export const IGNORED = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.git/**',
  '**/.turbo/**',
  '**/.next/**',
  '**/.vercel/**',
  '**/coverage/**',
  '**/*.min.js',
  '**/*.min.css',
  '**/*.d.ts',
]

/** Paths are relative to root with forward slashes, sorted. */
export async function walkProject(
  root: string,
): Promise<{ files: DiscoveredFile[]; warnings: Warning[] }> {
  const paths = await globby('**/*', {
    cwd: root,
    gitignore: true,
    ignoreFiles: ['.archmapignore'],
    ignore: IGNORED,
    dot: false,
  })
  const files: DiscoveredFile[] = []
  const warnings: Warning[] = []

  for (const file of paths.sort()) {
    const language = extensionToLanguage[path.extname(file).toLowerCase()]
    if (!language) continue
    try {
      const { size } = await stat(path.join(root, file))
      if (size > MAX_FILE_BYTES) {
        warnings.push({ file, kind: 'skipped-file', message: 'larger than 1 MB' })
        continue
      }
      files.push({ path: file, language, size })
    } catch (error) {
      warnings.push({ file, kind: 'skipped-file', message: errorMessage(error) })
    }
  }
  return { files, warnings }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
