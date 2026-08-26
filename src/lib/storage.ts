import type { Snippet, SnippetVersion, Settings } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { loadRecords, replaceAllRecords } from './pomodoroHistory'
import { getTrashedList, setTrash } from './snippetTrash'

const NS = 'codenote:v1:'
const K_SNIPPETS = NS + 'snippets'
const K_SETTINGS = NS + 'settings'

export function loadSnippets(): Record<string, Snippet> {
  try {
    const raw = JSON.parse(localStorage.getItem(K_SNIPPETS) ?? '{}')
    return typeof raw === 'object' && raw !== null ? raw : {}
  } catch {
    return {}
  }
}

type StorageErrorHandler = (message: string) => void
let onStorageError: StorageErrorHandler = () => {}

/** Lets the UI layer surface storage failures (e.g. quota) as toasts. */
export function setStorageErrorHandler(fn: StorageErrorHandler) {
  onStorageError = fn
}

function persistSnippets(all: Record<string, Snippet>) {
  try {
    localStorage.setItem(K_SNIPPETS, JSON.stringify(all))
  } catch {
    onStorageError('Local storage is full. Export a backup and remove old snippets to free space.')
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingSave: Record<string, Snippet> | null = null
export function scheduleSaveSnippets(all: Record<string, Snippet>) {
  pendingSave = all
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    pendingSave = null
    persistSnippets(all)
  }, 300)
}

/** Flush any pending debounced write synchronously (used before reading storage). */
export function flushSnippets() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (pendingSave) {
    persistSnippets(pendingSave)
    pendingSave = null
  }
}
export function saveSnippetNow(snippet: Snippet) {
  const all = loadSnippets()
  all[snippet.id] = snippet
  persistSnippets(all)
}

export function deleteSnippetById(id: string) {
  const all = loadSnippets()
  delete all[id]
  persistSnippets(all)
}

// ── Settings ────────────────────────────────────────────────────────────────

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(K_SETTINGS) ?? '{}')
    return {
      theme: { mode: raw?.theme?.mode ?? DEFAULT_SETTINGS.theme.mode },
      ai: { ...DEFAULT_SETTINGS.ai, ...(raw?.ai ?? {}) },
      pomodoro: { ...DEFAULT_SETTINGS.pomodoro, ...(raw?.pomodoro ?? {}) },
      trashRetentionDays: raw?.trashRetentionDays ?? DEFAULT_SETTINGS.trashRetentionDays,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(K_SETTINGS, JSON.stringify(s))
}

// ── Backup export / import ──────────────────────────────────────────────────

export function exportBackup(includeApiKey: boolean): void {
  flushSnippets()
  const payload = {
    app: 'codenote',
    schema: 1,
    exportedAt: new Date().toISOString(),
    data: {
      snippets: loadSnippets(),
      trash: getTrashedList(),
      history: JSON.parse(localStorage.getItem(NS + 'history') ?? '{}'),
      pomodoroRecords: loadRecords(),
      settings: {
        theme: loadSettings().theme,
        ...(includeApiKey ? { ai: loadSettings().ai } : {}),
        pomodoro: loadSettings().pomodoro,
        trashRetentionDays: loadSettings().trashRetentionDays,
      },
    },
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `codenote-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function importBackup(jsonText: string): boolean {
  try {
    const parsed = JSON.parse(jsonText)
    const d = parsed.data
    if (!d || typeof d !== 'object' || !d.snippets) return false

    localStorage.setItem(K_SNIPPETS, JSON.stringify(d.snippets))
    if (Array.isArray(d.trash)) {
      const obj: Record<string, Snippet> = {}
      for (const s of d.trash) if (s && typeof s.id === 'string') obj[s.id] = s
      setTrash(obj)
    }
    if (d.history && typeof d.history === 'object') {
      localStorage.setItem(NS + 'history', JSON.stringify(d.history))
    }
    if (Array.isArray(d.pomodoroRecords)) replaceAllRecords(d.pomodoroRecords)
    if (d.settings?.theme) {
      const cur = loadSettings()
      saveSettings({ ...cur, theme: d.settings.theme })
    }
    if (d.settings?.ai) {
      const cur = loadSettings()
      saveSettings({ ...cur, ai: { ...cur.ai, ...d.settings.ai } })
    }
    if (d.settings?.pomodoro) {
      const cur = loadSettings()
      saveSettings({ ...cur, pomodoro: { ...cur.pomodoro, ...d.settings.pomodoro } })
    }
    if (typeof d.settings?.trashRetentionDays === 'number') {
      const cur = loadSettings()
      saveSettings({ ...cur, trashRetentionDays: d.settings.trashRetentionDays })
    }
    return true
  } catch {
    return false
  }
}

export function wipeAllData(): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(NS)) localStorage.removeItem(key)
  }
}

export interface StorageStats {
  bytes: number
  snippetCount: number
  versionCount: number
}

export function storageStats(): StorageStats {
  let bytes = 0
  let snippetCount = 0
  let versionCount = 0
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (!k?.startsWith(NS)) continue
    const v = localStorage.getItem(k) ?? ''
    bytes += k.length + v.length
    if (k === K_SNIPPETS) {
      try { snippetCount = Object.keys(JSON.parse(v)).length } catch { /* ignore */ }
    }
    if (k.endsWith(':history')) {
      try {
        versionCount = Object.values(JSON.parse(v) as Record<string, unknown[]>)
          .reduce((n, arr) => n + arr.length, 0)
      } catch { /* ignore */ }
    }
  }
  return { bytes, snippetCount, versionCount }
}
