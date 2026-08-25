import type { SnippetVersion } from '../types'

const MAX_VERSIONS = 20

interface HistoryMap {
  [snippetId: string]: SnippetVersion[]
}

let history: HistoryMap = {}
try {
  history = JSON.parse(localStorage.getItem('codenote:v1:history') ?? '{}')
} catch {
  history = {}
}

let flushTimer: ReturnType<typeof setTimeout> | null = null
function flush() {
  try {
    localStorage.setItem('codenote:v1:history', JSON.stringify(history))
  } catch {
    // quota — drop oldest entries per snippet and retry once
    for (const id of Object.keys(history)) {
      history[id] = history[id].slice(0, Math.max(2, Math.ceil(history[id].length / 2)))
    }
    try {
      localStorage.setItem('codenote:v1:history', JSON.stringify(history))
    } catch { /* give up silently */ }
  }
}
function scheduleFlush() {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(flush, 300)
}

function newId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function pushHistory(
  snippetId: string,
  snap: Pick<SnippetVersion, 'code' | 'title' | 'notes' | 'tags'>,
  trigger: SnippetVersion['trigger'],
): void {
  if (!history[snippetId]) history[snippetId] = []
  history[snippetId].unshift({
    versionId: newId(),
    savedAt: new Date().toISOString(),
    trigger,
    ...snap,
  })
  if (history[snippetId].length > MAX_VERSIONS) history[snippetId].length = MAX_VERSIONS
  scheduleFlush()
}

export function getHistory(snippetId: string): SnippetVersion[] {
  return history[snippetId] ?? []
}

export function deleteHistory(snippetId: string): void {
  delete history[snippetId]
  scheduleFlush()
}

/** Re-attach a version list captured before a delete (undo support). */
export function restoreHistory(snippetId: string, versions: SnippetVersion[]): void {
  if (!versions.length) return
  history[snippetId] = versions
  scheduleFlush()
}

export function clearAllHistory(): void {
  history = {}
  flush()
}
