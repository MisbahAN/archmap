// Copies the parser runtime, the grammars and the report's two browser libraries next to the build, so they ship in the package.
import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const outDir = path.resolve(import.meta.dirname, '../wasm')
mkdirSync(outDir, { recursive: true })

const files = [
  ['web-tree-sitter', 'web-tree-sitter.wasm'],
  ['tree-sitter-typescript', 'tree-sitter-typescript.wasm'],
  ['tree-sitter-typescript', 'tree-sitter-tsx.wasm'],
  ['tree-sitter-javascript', 'tree-sitter-javascript.wasm'],
  ['tree-sitter-python', 'tree-sitter-python.wasm'],
  ['tree-sitter-go', 'tree-sitter-go.wasm'],
  ['tree-sitter-java', 'tree-sitter-java.wasm'],
  ['tree-sitter-c-sharp', 'tree-sitter-c_sharp.wasm'],
  ['tree-sitter-cpp', 'tree-sitter-cpp.wasm'],
  ['tree-sitter-rust', 'tree-sitter-rust.wasm'],
  ['tree-sitter-ruby', 'tree-sitter-ruby.wasm'],
]

for (const [pkg, file] of files) {
  const dir = path.resolve(import.meta.dirname, '../node_modules', pkg)
  copyFileSync(path.join(dir, file), path.join(outDir, file))
}

const vendorDir = path.resolve(import.meta.dirname, '../templates/vendor')
mkdirSync(vendorDir, { recursive: true })
for (const [pkg, file] of [
  ['mermaid', 'dist/mermaid.min.js'],
  ['svg-pan-zoom', 'dist/svg-pan-zoom.min.js'],
]) {
  copyFileSync(
    path.resolve(import.meta.dirname, '../node_modules', pkg, file),
    path.join(vendorDir, path.basename(file)),
  )
}
