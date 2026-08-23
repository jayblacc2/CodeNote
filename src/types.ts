// ── Core data contracts (persisted in localStorage) ─────────────────────────

export interface Snippet {
  id: string
  title: string
  code: string
  language: string
  languageConfirmed: boolean // true once user manually overrides detection
  notes: string // free-form Markdown
  tags: string[]
  favorite: boolean
  createdAt: string // ISO 8601, immutable after creation
  updatedAt: string // ISO 8601, refreshed on every save
}

export interface SnippetVersion {
  versionId: string
  savedAt: string
  code: string
  title: string
  notes: string
  tags: string[]
  trigger: 'manual-edit' | 'ai-refactor' | 'revert'
}

export type ThemeMode = 'light' | 'dark' | 'system'

export interface Settings {
  theme: { mode: ThemeMode }
  ai: {
    apiKey: string
    baseUrl: string
    model: string
  }
}

export const DEFAULT_SETTINGS: Settings = {
  theme: { mode: 'system' },
  ai: {
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
}
