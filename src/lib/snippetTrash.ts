// ── Deleted snippet trash ─────────────────────────────────────────
// Deleting a snippet moves it here (deletedAt set) instead of removing
// it for good, so it can be restored. An automatic retention sweep
// permanently purges entries that have sat in the trash too long.

import type { Snippet } from '../types'

const NS = 'codenote:v1:'
const K_TRASH = NS + 'snippet-trash'
const DAY_MS = 86_400_000

export function loadTrash(): Record<string, Snippet> {
  try {
    const raw = JSON.parse(localStorage.getItem(K_TRASH) ?? '{}')
    return typeof raw === 'object' && raw !== null ? raw : {}
  } catch {
    return {}
  }
}

function persistTrash(all: Record<string, Snippet>) {
  try {
    localStorage.setItem(K_TRASH, JSON.stringify(all))
  } catch {
    /* quota exceeded — non-critical trash data */
  }
}

/** Move snippets into the trash, stamping deletedAt. */
export function trashSnippets(snippets: Snippet[]): void {
  if (!snippets.length) return
  const all = loadTrash()
  const now = new Date().toISOString()
  for (const s of snippets) all[s.id] = { ...s, deletedAt: now }
  persistTrash(all)
}

/** Pull snippets back out of the trash; returns the restored snippets. */
export function restoreTrashed(ids: string[]): Snippet[] {
  if (!ids.length) return []
  const all = loadTrash()
  const restored: Snippet[] = []
  for (const id of ids) {
    const s = all[id]
    if (s) {
      restored.push({ ...s, deletedAt: undefined })
      delete all[id]
    }
  }
  persistTrash(all)
  return restored
}

/** Permanently delete snippets from the trash (unrecoverable). */
export function purgeTrashed(ids: string[]): void {
  if (!ids.length) return
  const all = loadTrash()
  for (const id of ids) delete all[id]
  persistTrash(all)
}

export function getTrashedList(): Snippet[] {
  return Object.values(loadTrash()).sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''))
}

/** Wholesale replace (used by backup import). */
export function setTrash(all: Record<string, Snippet>): void {
  const clean: Record<string, Snippet> = {}
  for (const s of Object.values(all)) if (s && typeof s.id === 'string') clean[s.id] = s
  persistTrash(clean)
}

/**
 * Retention sweep: permanently purges trashed snippets deleted more than
 * `days` ago. Returns how many were purged.
 */
export function applyTrashRetention(days: number): number {
  const cut = Date.now() - Math.max(0, days) * DAY_MS
  const all = loadTrash()
  const kept: Record<string, Snippet> = {}
  let purged = 0
  for (const s of Object.values(all)) {
    const d = Date.parse(s.deletedAt ?? '')
    if (d && d <= cut) purged++
    else kept[s.id] = s
  }
  persistTrash(kept)
  return purged
}
