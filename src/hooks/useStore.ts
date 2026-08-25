// Shared store: React state mirrored to localStorage (debounced writes).

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Snippet, Settings } from '../types'
import {
  loadSnippets,
  loadSettings,
  saveSettings,
  scheduleSaveSnippets,
  deleteSnippetById,
} from '../lib/storage'
import { deleteHistory } from '../lib/versionStore'
import { createSnippet, newId } from '../lib/utils'
import {
  loadTrash,
  trashSnippets,
  restoreTrashed,
  purgeTrashed,
  applyTrashRetention,
} from '../lib/snippetTrash'

export interface StoreApi {
  snippets: Record<string, Snippet>
  trashed: Record<string, Snippet>
  settings: Settings
  createNewSnippet: () => Snippet
  updateSnippet: (s: Snippet) => void
  deleteSnippet: (id: string) => void
  restoreSnippet: (s: Snippet) => void
  restoreTrashedSnippets: (ids: string[]) => void
  purgeTrashedSnippets: (ids: string[]) => void
  emptyTrash: () => void
  toggleFavorite: (id: string) => void
  saveSettingsNow: (s: Settings) => void
  markReviewed: (id: string, intervalDays: number) => void
  /** Adjust only the review interval; keeps the snippet due today (for "again"). */
  setReviewInterval: (id: string, intervalDays: number) => void
}

export function useStore(): StoreApi {
  const [snippets, setSnippets] = useState<Record<string, Snippet>>(() => loadSnippets())
  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const [trashed, setTrashed] = useState<Record<string, Snippet>>(() => {
    applyTrashRetention(loadSettings().trashRetentionDays)
    return loadTrash()
  })
  const storeRef = useRef(snippets)
  storeRef.current = snippets

  // Debounced persistence of the whole snippet map
  useEffect(() => {
    const t = setTimeout(() => scheduleSaveSnippets(storeRef.current), 200)
    return () => clearTimeout(t)
  }, [snippets])

  // Trash retention sweep: purge trashed snippets older than the retention window
  useEffect(() => {
    if (applyTrashRetention(settings.trashRetentionDays) > 0) setTrashed(loadTrash())
  }, [settings.trashRetentionDays])

  const createNewSnippet = useCallback(() => {
    const s = createSnippet('', 'plaintext')
    setSnippets(prev => ({ ...prev, [s.id]: s }))
    return s
  }, [])

  const updateSnippet = useCallback((s: Snippet) => {
    setSnippets(prev => ({ ...prev, [s.id]: s }))
  }, [])

  const deleteSnippet = useCallback((id: string) => {
    const s = storeRef.current[id]
    if (!s) return
    setSnippets(prev => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    setTrashed(prev => ({ ...prev, [id]: { ...s, deletedAt: new Date().toISOString() } }))
    trashSnippets([s])
    deleteSnippetById(id)
    deleteHistory(id)
  }, [])

  // Re-add a captured snippet (undo delete); the debounced save effect persists it.
  const restoreSnippet = useCallback((s: Snippet) => {
    const fresh: Snippet = { ...s, deletedAt: undefined }
    setSnippets(prev => (prev[s.id] ? prev : { ...prev, [s.id]: fresh }))
    restoreTrashed([s.id])
    setTrashed(loadTrash())
  }, [])

  // Restore selected trashed snippets back into the library.
  const restoreTrashedSnippets = useCallback((ids: string[]) => {
    const restored = restoreTrashed(ids)
    if (!restored.length) return
    setSnippets(prev => {
      const next = { ...prev }
      for (const s of restored) next[s.id] = s
      return next
    })
    setTrashed(loadTrash())
  }, [])

  // Permanently delete selected trashed snippets.
  const purgeTrashedSnippets = useCallback((ids: string[]) => {
    purgeTrashed(ids)
    setTrashed(loadTrash())
  }, [])

  // Empty the whole trash.
  const emptyTrash = useCallback(() => {
    purgeTrashed(Object.keys(loadTrash()))
    setTrashed({})
  }, [])

  const toggleFavorite = useCallback((id: string) => {
    setSnippets(prev => {
      const s = prev[id]
      if (!s) return prev
      return { ...prev, [id]: { ...s, favorite: !s.favorite, updatedAt: new Date().toISOString() } }
    })
  }, [])

  const saveSettingsNow = useCallback((s: Settings) => {
    saveSettings(s)
    setSettings(s)
  }, [])

  const markReviewed = useCallback((id: string, intervalDays: number) => {
    setSnippets(prev => {
      const s = prev[id]
      if (!s) return prev
      return { ...prev, [id]: { ...s, lastReviewedAt: new Date().toISOString(), reviewIntervalDays: intervalDays } }
    })
  }, [])

  const setReviewInterval = useCallback((id: string, intervalDays: number) => {
    setSnippets(prev => {
      const s = prev[id]
      if (!s) return prev
      return { ...prev, [id]: { ...s, reviewIntervalDays: intervalDays } }
    })
  }, [])

  return {
    snippets,
    trashed,
    settings,
    createNewSnippet,
    updateSnippet,
    deleteSnippet,
    restoreSnippet,
    restoreTrashedSnippets,
    purgeTrashedSnippets,
    emptyTrash,
    toggleFavorite,
    saveSettingsNow,
    markReviewed,
    setReviewInterval,
  }
}

export { newId }