import type { AnalysisGraph } from './types.js'

export function createEmptyGraph(project: { name: string; root: string }): AnalysisGraph {
  return {
    version: '0.1.0',
    project: { ...project, analyzedAt: new Date().toISOString() },
    stats: {
      fileCount: 0,
      lineCount: 0,
      moduleCount: 0,
      routeCount: 0,
      modelCount: 0,
      dependencyCount: 0,
    },
    files: [],
    modules: [],
    functions: [],
    classes: [],
    imports: [],
    routes: [],
    models: [],
    entryPoints: [],
    dependencies: [],
    unreadManifests: [],
    warnings: [],
    system: { parts: [], links: [] },
  }
}
