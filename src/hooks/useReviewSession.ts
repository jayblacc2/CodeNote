// Review session state: "deals with" cards one at a time so the queue is
// never mutated mid-session. Each rated/skipped card lands in the `done`
// set, which makes the current card the first one still left in the queue.
// buildQueue() recomputes from store state, and the done-set closes over any
// shifts, so cards are never skipped or silently dropped.

import { useCallback, useMemo, useState } from 'react'
import type { ReviewItem } from '../lib/review'

export interface ReviewSession {
  /** The next unfinished card, or undefined when the session is complete. */
  current: ReviewItem | undefined
  /** Total cards at session start (stable while the queue changes). */
  total: number
  /** Cards already dealt with this session. */
  reviewed: number
  /** Human-readable progress like "3 / 10". */
  progress: string
  /** Mark the current card as dealt with and move on. */
  finish: () => void
  /** Clear all progress so the session can run again. */
  restart: () => void
}

export function useReviewSession(queue: ReviewItem[]): ReviewSession {
  const [done, setDone] = useState<Set<string>>(new Set())

  const visibleQueue = useMemo(
    () => queue.filter(item => !done.has(item.snippet.id)),
    [queue, done]
  )
  const current: ReviewItem | undefined = visibleQueue[0]
  const total = queue.length
  const reviewed = total - visibleQueue.length

  const finish = useCallback(() => {
    if (!current) return
    setDone(prev => {
      const next = new Set(prev)
      next.add(current.snippet.id)
      return next
    })
  }, [current])

  const restart = useCallback(() => {
    setDone(new Set())
  }, [])

  return {
    current,
    total,
    reviewed,
    progress: `${Math.min(reviewed + 1, total)} / ${total}`,
    finish,
    restart,
  }
}