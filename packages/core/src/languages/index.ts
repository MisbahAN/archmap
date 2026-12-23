import type { Language } from '../graph/types.js'
import { csharp } from './csharp.js'
import { go } from './go.js'
import { java } from './java.js'
import { python } from './python.js'
import type { LanguageSupport } from './types.js'

export type { FileAnalysis, ImportResolver, LanguageSupport } from './types.js'

/** TypeScript and JavaScript have their own, richer extractors in `extractors/`. */
export const languageToSupport: Partial<Record<Language, LanguageSupport>> = {
  csharp,
  go,
  java,
  python,
}
