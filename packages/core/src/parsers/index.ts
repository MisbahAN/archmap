import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Language, Parser, type Tree } from 'web-tree-sitter'
import type { Language as SourceLanguage } from '../graph/types.js'

type Grammar = SourceLanguage | 'tsx'

const grammarToWasm: Record<Grammar, string> = {
  typescript: 'tree-sitter-typescript.wasm',
  tsx: 'tree-sitter-tsx.wasm',
  javascript: 'tree-sitter-javascript.wasm',
  python: 'tree-sitter-python.wasm',
  go: 'tree-sitter-go.wasm',
  java: 'tree-sitter-java.wasm',
  csharp: 'tree-sitter-c_sharp.wasm',
  cpp: 'tree-sitter-cpp.wasm',
  rust: 'tree-sitter-rust.wasm',
  ruby: 'tree-sitter-ruby.wasm',
}

// Core and the CLI bundle both keep `wasm/` one level above their `dist/`.
const wasmDir = fileURLToPath(new URL('../wasm/', import.meta.url))

const grammarToParser = new Map<Grammar, Promise<Parser>>()
let runtimeReady: Promise<void> | undefined

export function grammarFor(language: SourceLanguage, filePath: string): Grammar {
  return language === 'typescript' && filePath.endsWith('.tsx') ? 'tsx' : language
}

function getParser(grammar: Grammar): Promise<Parser> {
  runtimeReady ??= Parser.init({
    locateFile: (name: string) => path.join(wasmDir, name),
  })
  let parser = grammarToParser.get(grammar)
  if (!parser) {
    parser = runtimeReady.then(async () => {
      const created = new Parser()
      created.setLanguage(await Language.load(path.join(wasmDir, grammarToWasm[grammar])))
      return created
    })
    grammarToParser.set(grammar, parser)
  }
  return parser
}

/** Syntax errors do not throw: tree-sitter still returns a tree. A missing grammar rejects. */
export async function parseSource(
  language: SourceLanguage,
  filePath: string,
  source: string,
): Promise<Tree> {
  const parser = await getParser(grammarFor(language, filePath))
  const tree = parser.parse(source)
  if (!tree) throw new Error('parser returned no tree')
  return tree
}
