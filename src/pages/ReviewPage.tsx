// Flashcard review mode: walks through snippets that are due for review
// (default: not reviewed in 7 days). Shows title + tags + notes, hides
// the code, and lets the user "Reveal" to compare. "Know it" stamps
// lastReviewedAt; "See again" leaves the snippet in the queue for now.

import { useEffect, useMemo, useState } from 'react'
import type { StoreApi } from '../hooks/useStore'
import { buildQueue, dueLabel, nextInterval, type ReviewItem, type ReviewRating } from '../lib/review'
import { CodeBlock } from '../components/CodeBlock'
import { renderMarkdown } from '../lib/markdown'
import { useToast } from '../components/toast'
import { IconCheck, IconRotateCcw, IconEye, IconArrowRight } from '../components/icons'

interface Props {
  store: StoreApi
  onOpen: (id: string) => void
}

export function ReviewPage({ store, onOpen }: Props) {
  const toast = useToast()
  const queue = useMemo(() => buildQueue(store.snippets), [store.snippets])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  // Tracks the items the user explicitly deferred so we don't re-show
  // them this session, but new items in the queue can still be added.
  const [skipped, setSkipped] = useState<Set<string>>(new Set())

  // Reset when the underlying queue shrinks (e.g. deletion)
  useEffect(() => {
    if (index >= queue.length) setIndex(0)
  }, [queue.length, index])

  const visibleQueue = queue.filter(item => !skipped.has(item.snippet.id))
  const current: ReviewItem | undefined = visibleQueue[index]
  const completed = skipped.size + (current ? 0 : visibleQueue.length - index)
  const total = queue.length

  const advance = () => {
    setRevealed(false)
    setIndex(i => i + 1)
  }

  const onSkip = () => {
    if (!current) return
    setSkipped(prev => {
      const next = new Set(prev)
      next.add(current.snippet.id)
      return next
    })
    advance()
  }

  /** Rate the current snippet: again → shorter interval + stays due today. */
  const rate = (rating: ReviewRating) => {
    if (!current) return
    const s = current.snippet
    const interval = nextInterval(s.reviewIntervalDays, rating)
    if (rating === 'again') {
      store.setReviewInterval(s.id, interval)
      setSkipped(prev => {
        const next = new Set(prev)
        next.add(s.id)
        return next
      })
      toast(`"${s.title || 'Untitled'}" — will ask again, sooner`, 'info')
    } else {
      store.markReviewed(s.id, interval)
      toast(`"${s.title || 'Untitled'}" — next review in ${interval} day${interval === 1 ? '' : 's'}`, 'success')
    }
    advance()
  }

  // Keyboard: Space/Enter to reveal, ← Again, Space Good, → Easy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      if (typing) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (!current) return
        if (!revealed) setRevealed(true)
        else rate('good')
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (revealed) rate('easy')
        else setRevealed(true)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (revealed) rate('again')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (total === 0) {
    return (
      <main className="page review-page" aria-labelledby="review-h1">
        <h1 id="review-h1" className="sr-only">Review flashcards</h1>
        <div className="empty-state">
          <svg width="92" height="92" viewBox="0 0 64 64" fill="none" aria-hidden>
            <rect x="6" y="10" width="44" height="36" rx="4" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
            <rect x="14" y="18" width="44" height="36" rx="4" fill="none" stroke="var(--cyan)" strokeWidth="2.5" />
            <path d="M22 30 h28 M22 36 h20 M22 42 h24" stroke="var(--text-3)" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <h2>Nothing to review yet</h2>
          <p>Snippets become due for review after <strong>7 days</strong> (ratings adjust the pace: <em>Again</em> brings cards back sooner, <em>Easy</em> spaces them out). Create a few snippets and check back in a week, or open one from the Library.</p>
        </div>
      </main>
    )
  }

  if (!current) {
    return (
      <main className="page review-page" aria-labelledby="review-h1">
        <h1 id="review-h1" className="sr-only">Review flashcards</h1>
        <div className="empty-state review-done">
            <IconCheck size={48} />
            <h2>You're all caught up!</h2>
            <p>You reviewed {total} snippet{total === 1 ? '' : 's'} this session. Come back later for more.</p>
            <button className="btn btn-primary" onClick={() => { setIndex(0); setSkipped(new Set()); setRevealed(false) }}>
              <IconRotateCcw size={15} /> Restart session
            </button>
          </div>
      </main>
    )
  }

  const s = current.snippet
  const progress = `${index + 1} / ${visibleQueue.length}`

  return (
    <main className="page review-page" aria-labelledby="review-h1">
      <h1 id="review-h1" className="sr-only">Review flashcards</h1>

      <div className="review-head">
        <div className="review-head-meta">
          <span className="review-progress">{progress}</span>
          <span className={`review-status ${current.overdueDays > 0 ? 'overdue' : 'on-time'}`}>
            {dueLabel(current)}
          </span>
        </div>
        <div className="review-actions-top">
          <button className="btn btn-ghost" onClick={() => onOpen(s.id)}>
            <IconArrowRight size={14} /> Open in editor
          </button>
        </div>
      </div>

      <article className="review-card glass" aria-live="polite">
        <header className="review-card-head">
          <h2 className="review-title">{s.title || 'Untitled snippet'}</h2>
          <div className="review-tags">
            {s.language && <span className="lang-chip">{s.language}</span>}
            {s.tags.slice(0, 6).map(t => <span className="tag" key={t}>#{t}</span>)}
          </div>
        </header>

        {s.notes.trim() ? (
          <div
            className="review-notes"
            // Markdown is authored by the user themselves; same trust level as the editor
            dangerouslySetInnerHTML={{ __html: renderMarkdown(s.notes) }}
          />
        ) : (
          <p className="review-empty-notes">No notes for this snippet — recall from memory before revealing.</p>
        )}

        {revealed ? (
          <div className="review-code">
            <CodeBlock code={s.code} language={s.language} maxHeight={420} showLineNumbers />
          </div>
        ) : (
          <div className="review-placeholder">
            <IconEye size={20} />
            <p>Code hidden — try to recall it from your notes or the title alone.</p>
            <button className="btn btn-ghost" onClick={() => setRevealed(true)}>
              <IconEye size={14} /> Reveal code
            </button>
          </div>
        )}

        <footer className="review-card-foot">
          {revealed ? (
            <>
              <button className="btn btn-ghost" onClick={() => rate('again')} title="Got it wrong — ask again sooner (←)">
                <IconRotateCcw size={14} /> Again
              </button>
              <button className="btn btn-primary" onClick={() => rate('good')} title="Recalled it — keep the pace (Space)">
                <IconCheck size={14} /> Good
              </button>
              <button className="btn btn-ghost" onClick={() => rate('easy')} title="Trivial — extend the interval (→)">
                Easy
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" onClick={onSkip} title="Skip for now">
                Skip
              </button>
              <button className="btn btn-primary" onClick={() => setRevealed(true)} title="Reveal (Space)">
                <IconEye size={14} /> Reveal
              </button>
            </>
          )}
        </footer>
      </article>

      <p className="review-hint">
        <kbd>Space</kbd> reveal · <kbd>←</kbd> again · <kbd>Space</kbd> good · <kbd>→</kbd> easy
      </p>
    </main>
  )
}
