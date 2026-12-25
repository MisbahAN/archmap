/** An AI-written overview and who wrote it; shown in archmap.md and the report. */
export interface AiSummary {
  text: string
  provider: string
  model: string
}

// shortcut: a map past this size is cut, not summarized; split by module when someone scans something bigger.
const MAX_CONTEXT_CHARS = 120_000

function limited(markdown: string): string {
  return markdown.length <= MAX_CONTEXT_CHARS
    ? markdown
    : `${markdown.slice(0, MAX_CONTEXT_CHARS)}\n\n(The map was cut here to fit.)`
}

const RULES = 'Use only facts in the map. If the map does not say, say that you do not know.'

export const SUMMARY_SYSTEM = `You explain a codebase to a developer who is new to it. ${RULES}`

export const summaryRequest = (markdown: string) =>
  `Write 4 to 6 short bullets: what the project does, the main modules and how they depend on each other, where data is stored, the API surface, and anything that looks risky, such as a module many others depend on. No headings.\n\n${limited(markdown)}`

export const chatSystem = (markdown: string) =>
  `You answer questions about one codebase from its architecture map. ${RULES}\n\n${limited(markdown)}`
