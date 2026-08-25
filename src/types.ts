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
  /** ISO 8601 timestamp of the most recent successful flashcard review. */
  lastReviewedAt?: string
  /** Days until this snippet is next due; adjusted by review ratings (default 7). */
  reviewIntervalDays?: number
  /** ISO 8601 — set once the snippet is moved to the trash (recoverable). */
  deletedAt?: string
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

export interface PomodoroSettings {
  focusMin: number
  shortMin: number
  longMin: number
  sessionsBeforeLong: number
  autoStartNext: boolean
}

export interface Settings {
  theme: { mode: ThemeMode }
  ai: {
    apiKey: string
    baseUrl: string
    model: string
  }
  pomodoro: PomodoroSettings
  /** Auto-delete trashed snippets after this many days (from the moment they were trashed). */
  trashRetentionDays: number
}

export const DEFAULT_SETTINGS: Settings = {
  theme: { mode: 'system' },
  ai: {
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  pomodoro: {
    focusMin: 25,
    shortMin: 5,
    longMin: 15,
    sessionsBeforeLong: 4,
    autoStartNext: true,
  },
  trashRetentionDays: 30,
}
