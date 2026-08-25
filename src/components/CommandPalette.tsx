// ⌘K command palette — the app's "command center": jump to any snippet,
// create, navigate, or flip the theme without leaving the keyboard.
//
// Pattern notes:
// - Controlled component: App owns `open`, palette owns everything else,
//   so both the topbar trigger and the global shortcut drive one source of truth.
// - Always mounted: the ⌘K listener lives here (not App) keeping shortcut
//   wiring co-located with the UI it opens.
// - Flat item model with section headers: one index space for ArrowUp/Down
//   while rendering grouped Actions / Snippets.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { StoreApi } from '../hooks/useStore'
import type { Route } from '../App'
import type { Snippet } from '../types'
import { LANGUAGES } from '../lib/languages'
import { timeAgo } from '../lib/utils'
import {
  IconSearch,
  IconPlus,
  IconSettings,
  IconHome,
  IconSun,
  IconMoon,
  IconCommand,
  IconTimer,
  IconRotateCcw,
  IconBrain,
  IconChartBar,
} from './icons'
import type { PomodoroApi } from '../hooks/usePomodoro'

export const MOD_KEY =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

interface Props {
  store: StoreApi
  open: boolean
  onChange: (open: boolean) => void
  navigate: (r: Route) => void
  toggleTheme: () => void
  darkNow: boolean
  pomodoro: PomodoroApi
  onShowHelp: () => void
}

type Item =
  | { kind: 'action'; key: string; label: string; sub?: string; icon: ReactNode; haystack: string; run: () => void }
  | { kind: 'snippet'; key: string; label: string; sub: string; langLabel: string; haystack: string; score: number; run: () => void }

/** Rank a snippet against the query; 0 means no match. Empty query = recency rank. */
function scoreSnippet(s: Snippet, q: string): number {
  if (!q) return 1
  const title = s.title.toLowerCase()
  if (title.startsWith(q)) return 120
  if (title.includes(q)) return 100
  if (s.tags.some(t => t.toLowerCase().includes(q))) return 70
  if (s.language.toLowerCase().includes(q)) return 60
  if (s.notes.toLowerCase().includes(q)) return 40
  if (s.code.toLowerCase().includes(q)) return 20
  return 0
}

export function CommandPalette({ store, open, onChange, navigate, toggleTheme, darkNow, pomodoro, onShowHelp }: Props) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const snippets = useMemo(() => Object.values(store.snippets), [store.snippets])

  const actions: Extract<Item, { kind: 'action' }>[] = useMemo(
    () => [
      {
        kind: 'action',
        key: 'act-new',
        label: 'New snippet',
        sub: 'N',
        icon: <IconPlus size={14} />,
        haystack: 'new snippet create add',
        run: () => navigate({ name: 'editor', id: store.createNewSnippet().id }),
      },
      {
        kind: 'action',
        key: 'act-library',
        label: 'Go to Library',
        icon: <IconHome size={14} />,
        haystack: 'library home snippets list',
        run: () => navigate({ name: 'library' }),
      },
      {
        kind: 'action',
        key: 'act-review',
        label: 'Start review session',
        sub: 'R',
        icon: <IconBrain size={14} />,
        haystack: 'review flashcards recall spaced repetition study learn',
        run: () => navigate({ name: 'review' }),
      },
      {
        kind: 'action',
        key: 'act-stats',
        label: 'View statistics',
        icon: <IconChartBar size={14} />,
        haystack: 'stats statistics dashboard language tags charts analytics',
        run: () => navigate({ name: 'stats' }),
      },
      {
        kind: 'action',
        key: 'act-settings',
        label: 'Go to Settings',
        icon: <IconSettings size={14} />,
        haystack: 'settings preferences api key ai theme backup',
        run: () => navigate({ name: 'settings' }),
      },
      {
        kind: 'action',
        key: 'act-theme',
        label: darkNow ? 'Switch to light mode' : 'Switch to dark mode',
        icon: darkNow ? <IconMoon size={14} /> : <IconSun size={14} />,
        haystack: 'theme dark light mode appearance toggle',
        run: toggleTheme,
      },
      {
        kind: 'action',
        key: 'act-pomo',
        label: pomodoro.running ? `Pause ${pomodoro.label} timer` : `Start ${pomodoro.label} timer`,
        icon: <IconTimer size={14} />,
        haystack: 'pomodoro timer focus break start pause stop',
        run: pomodoro.toggle,
      },
      {
        kind: 'action',
        key: 'act-pomo-reset',
        label: 'Reset pomodoro timer',
        icon: <IconRotateCcw size={14} />,
        haystack: 'pomodoro timer reset restart',
        run: pomodoro.reset,
      },
      {
        kind: 'action',
        key: 'act-help',
        label: 'Keyboard shortcuts',
        sub: '?',
        icon: <IconCommand size={14} />,
        haystack: 'shortcuts keys help reference keyboard',
        run: onShowHelp,
      },
    ],
    [navigate, store, toggleTheme, darkNow, pomodoro, onShowHelp],
  )

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase()

    const matchedActions = actions.filter(a => !q || a.haystack.includes(q) || a.label.toLowerCase().includes(q))

    const matchedSnippets = snippets
      .map(s => ({ s, score: scoreSnippet(s, q) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score || b.s.updatedAt.localeCompare(a.s.updatedAt))
      .slice(0, 8)
      .map<Item>(({ s, score }) => ({
        kind: 'snippet',
        key: `sn-${s.id}`,
        label: s.title || 'Untitled snippet',
        sub: timeAgo(s.updatedAt),
        langLabel: LANGUAGES.find(l => l.value === s.language)?.label ?? s.language,
        haystack: '',
        score,
        run: () => navigate({ name: 'editor', id: s.id }),
      }))

    return [...matchedActions, ...matchedSnippets]
  }, [actions, snippets, query, navigate])

  // Reset transient state each time the palette opens; remember the
  // element that had focus so closing can hand it back (focus restore)
  useEffect(() => {
    if (open) {
      const prev = document.activeElement as HTMLElement | null
      setQuery('')
      setActive(0)
      // Focus after mount paint so autofocus wins over the opening click
      requestAnimationFrame(() => inputRef.current?.focus())
      return () => prev?.focus?.()
    }
  }, [open])

  // Global shortcuts: ⌘K / Ctrl+K toggles; Escape closes while open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onChange(!open)
        return
      }
      if (open && e.key === 'Escape') {
        e.preventDefault()
        onChange(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onChange])

  // Lock page scroll behind the overlay
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  // Keep the active option visible while arrowing through long lists
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const runItem = (item: Item | undefined) => {
    if (!item) return
    onChange(false)
    item.run()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(i => (items.length ? (i + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(i => (items.length ? (i - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      runItem(items[active])
    }
  }

  // Trap Tab inside the dialog so the overlay can never be bypassed
  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
    )
    if (focusables.length === 0) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const activeEl = document.activeElement
    if (e.shiftKey && (activeEl === first || activeEl === panel)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && activeEl === last) {
      e.preventDefault()
      first.focus()
    }
  }

  if (!open) return null

  let idx = -1
  const renderGroup = (label: string, groupItems: Item[]) => {
    if (groupItems.length === 0) return null
    const rows = groupItems.map(item => {
      idx += 1
      const i = idx
      const isActive = i === active
      return (
        <div
          key={item.key}
          data-idx={i}
          id={`cmdk-opt-${i}`}
          role="option"
          aria-selected={isActive}
          className={`cmdk-item ${isActive ? 'active' : ''}`}
          onMouseEnter={() => setActive(i)}
          onClick={() => runItem(item)}
        >
          {item.kind === 'action' ? (
            <span className="cmdk-item-icon">{item.icon}</span>
          ) : (
            <span className="cmdk-lang">{item.langLabel}</span>
          )}
          <span className="cmdk-item-label">{item.label}</span>
          {item.sub && <span className="cmdk-item-sub">{item.sub}</span>}
        </div>
      )
    })
    return (
      <div className="cmdk-group" key={label}>
        <div className="cmdk-group-label">{label}</div>
        {rows}
      </div>
    )
  }

  return (
    <div className="cmdk-backdrop" onClick={() => onChange(false)}>
      <div
        className="cmdk-panel"
        ref={panelRef}
        onKeyDown={trapTab}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={e => e.stopPropagation()}
      >
        <div className="cmdk-input-row">
          <IconSearch size={16} />
          <input
            ref={inputRef}
            className="cmdk-input"
            value={query}
            placeholder="Search snippets or type a command…"
            onChange={e => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded
            aria-controls="cmdk-list"
            aria-activedescendant={items[active] ? `cmdk-opt-${active}` : undefined}
            aria-label="Search commands and snippets"
            spellCheck={false}
            autoComplete="off"
          />
          <span className="cmdk-mod">{MOD_KEY} K</span>
        </div>

        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={listRef}>
          {items.length === 0 ? (
            <div className="cmdk-empty">No results for “{query.trim()}”</div>
          ) : (
            <>
              {renderGroup('Actions', items.filter(i => i.kind === 'action'))}
              {renderGroup('Snippets', items.filter(i => i.kind === 'snippet'))}
            </>
          )}
        </div>

        <div className="cmdk-footer">
          <span><kbd>↑↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  )
}
