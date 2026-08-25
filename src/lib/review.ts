// Lightweight spaced-repetition queue for the flashcard review mode.
//
// A snippet is "due" once its interval has elapsed since the last successful
// review (falling back to the snippet's updatedAt when never reviewed). Each
// review rating adjusts the interval: "again" shrinks it, "good" keeps it
// growing slowly, "easy" lengthens it. Default start interval is DUE_DAYS.

import type { Snippet } from '../types'

export const DUE_DAYS = 7

/** How well the user recalled a snippet; drives the next interval. */
export type ReviewRating = 'again' | 'good' | 'easy'

export interface ReviewItem {
  snippet: Snippet
  /** ms epoch when the snippet is next due, or null if never due. */
  dueAt: number | null
  /** "days overdue" for sort stability; negative if not yet due. */
  overdueDays: number
}

const DAY_MS = 24 * 60 * 60 * 1000
const MIN_INTERVAL = 1
const MAX_INTERVAL = 60

/** Next review interval in days for a given rating. */
export function nextInterval(current: number | undefined, rating: ReviewRating): number {
  const base = current ?? DUE_DAYS
  if (rating === 'again') return Math.max(MIN_INTERVAL, Math.round(base * 0.5))
  if (rating === 'easy') return Math.min(MAX_INTERVAL, Math.round(base * 1.6))
  return Math.min(MAX_INTERVAL, Math.round(base * 1.25))
}

/** Returns the timestamp the snippet is considered "next due". */
function nextDueAt(s: Snippet): number | null {
  if (!s.code.trim()) return null
  const ref = s.lastReviewedAt ?? s.updatedAt
  const refMs = Date.parse(ref)
  if (Number.isNaN(refMs)) return null
  return refMs + (s.reviewIntervalDays ?? DUE_DAYS) * DAY_MS
}

/** Sort key: most overdue first, then by updatedAt, then by title. */
function compareItems(a: ReviewItem, b: ReviewItem): number {
  // Most overdue first (higher overdueDays)
  if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays
  // Newer items first
  return Date.parse(b.snippet.updatedAt) - Date.parse(a.snippet.updatedAt)
}

/** Build the full review queue (overdue + due today), sorted. */
export function buildQueue(snippets: Record<string, Snippet>, now: number = Date.now()): ReviewItem[] {
  const items: ReviewItem[] = []
  for (const s of Object.values(snippets)) {
    const dueAt = nextDueAt(s)
    if (dueAt == null) continue
    const overdueDays = Math.floor((now - dueAt) / DAY_MS)
    if (overdueDays < 0) continue
    items.push({ snippet: s, dueAt, overdueDays })
  }
  items.sort(compareItems)
  return items
}

/** Count of currently-due snippets for badges. */
export function countDue(snippets: Record<string, Snippet>, now: number = Date.now()): number {
  let n = 0
  for (const s of Object.values(snippets)) {
    const dueAt = nextDueAt(s)
    if (dueAt == null) continue
    if (now >= dueAt) n += 1
  }
  return n
}

/** Friendly relative time ("3 days ago", "due today"). */
export function dueLabel(item: ReviewItem, now: number = Date.now()): string {
  const { overdueDays } = item
  if (overdueDays === 0) return 'due today'
  if (overdueDays === 1) return '1 day overdue'
  if (overdueDays > 0) return `${overdueDays} days overdue`
  return `due in ${Math.abs(overdueDays)} days`
}
