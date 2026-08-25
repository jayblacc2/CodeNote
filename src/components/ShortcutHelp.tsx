// "?" cheat-sheet — lists every global keyboard shortcut in one place.
// Reuses the command palette's backdrop/panel shell for visual consistency.

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { IconX } from './icons'
import { MOD_KEY } from './CommandPalette'

interface Props {
  open: boolean
  onClose: () => void
}

interface Row {
  keys: ReactNode
  desc: string
}

const K = (label: string) => <kbd>{label}</kbd>

const SHORTCUTS: Row[] = [
  { keys: K('N'), desc: 'Create a new snippet' },
  { keys: K('R'), desc: 'Start a flashcard review session' },
  { keys: K('/'), desc: 'Focus the library search' },
  { keys: <>{K(MOD_KEY)} {K('K')}</>, desc: 'Open the command palette' },
  { keys: <>{K(MOD_KEY)} {K('P')}</>, desc: 'Open pomodoro controls' },
  { keys: K('?'), desc: 'Show this reference' },
  { keys: <>{K('↑')} {K('↓')} {K('↵')}</>, desc: 'Navigate / open within the palette' },
  { keys: K('Esc'), desc: 'Close dialogs and panels' },
]

export function ShortcutHelp({ open, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    // Move focus into the dialog after paint so Esc/backdrop work for SRs
    requestAnimationFrame(() => panelRef.current?.focus())
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="cmdk-backdrop" onClick={onClose}>
      <div
        className="cmdk-panel shortcut-help"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
      >
        <div className="shortcut-head">
          <h2>Keyboard shortcuts</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close keyboard shortcuts" title="Close">
            <IconX size={16} />
          </button>
        </div>
        <div className="shortcut-list">
          {SHORTCUTS.map(r => (
            <div className="shortcut-row" key={r.desc}>
              <span className="shortcut-keys">{r.keys}</span>
              <span className="shortcut-desc">{r.desc}</span>
            </div>
          ))}
        </div>
        <div className="cmdk-footer">
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  )
}