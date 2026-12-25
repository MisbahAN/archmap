import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: false,
  banner: { js: '#!/usr/bin/env node' },
  noExternal: ['@archmap/core', 'elkjs', 'yaml'],
  clean: true,
})
