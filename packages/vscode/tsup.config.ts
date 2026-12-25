import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/extension.ts'],
  format: ['cjs'],
  outExtension: () => ({ js: '.cjs' }),
  dts: false,
  shims: true,
  external: ['vscode'],
  noExternal: ['@archmap/core', 'web-tree-sitter', 'globby', '@dagrejs/dagre'],
  clean: true,
})
