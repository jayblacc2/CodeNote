// Topbar Pomodoro widget — compact circular countdown that expands into a
// small control panel (reset / skip / session progress). Fully keyboard
// operable and theme-aware; uses SVG ring, no external assets.

import { useEffect, useRef, useState } from 'react'
import type { PomodoroApi } from '../hooks/usePomodoro'
import { formatTime } from '../lib/pomodoro'

interface Props {
  timer: PomodoroApi
  sessionsBeforeLong: number
}

export function PomodoroTimer({ timer, sessionsBeforeLong }: Props) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const { mode, running, remainingMs, totalMs, label, completed, todaySessions, toggle, reset, skip } = timer

  // Close on outside click / Escape; ⌘/Ctrl+P toggles the panel
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    const onShort = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setOpen(o => !o)
      }
    }
    window.addEventListener('keydown', onShort)
    return () => window.removeEventListener('keydown', onShort)
  }, [])

  const progress = totalMs > 0 ? remainingMs / totalMs : 0
  const R = 9
  const C = 2 * Math.PI * R
  const ringColor = mode === 'focus' ? 'var(--accent)' : 'var(--cyan)'
  const dots = Math.max(1, sessionsBeforeLong)

  return (
    <div className="pomo-wrap" ref={wrapRef}>
      <button
        className={`pomo-pill ${running ? 'running' : ''}`}
        onClick={toggle}
        aria-label={`${label} timer, ${formatTime(remainingMs)} remaining — click to ${running ? 'pause' : 'start'}`}
        title={`${label} — ${formatTime(remainingMs)} (${running ? 'pause' : 'start'})`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="ring-track" cx="12" cy="12" r={R} fill="none" stroke="var(--border-strong)" strokeWidth="3.5" />
          <circle
            cx="12" cy="12" r={R} fill="none"
            stroke={ringColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            transform="rotate(-90 12 12)"
            style={{ transition: 'stroke-dashoffset 0.5s linear' }}
          />
        </svg>
        <span className="pomo-time">{formatTime(remainingMs)}</span>
      </button>
      <button
        className="icon-btn pomo-more"
        aria-label={open ? 'Close pomodoro controls' : 'Open pomodoro controls'}
        aria-expanded={open}
        title="Pomodoro controls"
        onClick={() => setOpen(o => !o)}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={open ? { transform: 'rotate(180deg)' } : undefined}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="pomo-panel" role="menu" aria-label="Pomodoro controls">
          <div className="pomo-panel-head">
            <span className="pomo-phase" style={{ color: ringColor }}>{label}</span>
            <span className="pomo-caption" aria-hidden="true">
              {mode === 'focus' ? `Session ${Math.min(completed + 1, dots)}/${dots}` : 'Break'}
            </span>
          </div>
          <div className="pomo-dots" aria-hidden="true">
            {Array.from({ length: dots }).map((_, i) => (
              <span
                key={i}
                className={[
                  'pomo-dot',
                  i < completed % dots ? 'done' : '',
                  mode === 'focus' && i === completed % dots ? 'current' : '',
                ].join(' ')}
              />
            ))}
          </div>
          <div className="pomo-actions">
            <button className="btn btn-primary" onClick={toggle} role="menuitem">
              {running ? 'Pause' : 'Start'}
            </button>
            <button className="btn btn-ghost" onClick={reset} role="menuitem">Reset</button>
            <button className="btn btn-ghost" onClick={skip} role="menuitem">Skip</button>
          </div>
          {todaySessions > 0 && (
            <div className="pomo-stats">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2c.6 1.8-1.2 3-1.9 4.6A7.2 7.2 0 0 0 9.4 12a2.6 2.6 0 0 0 5.2 0c0-1-.4-2-1.1-2.8.4 1.5 1.8 2.4 1.8 4.1a5 5 0 1 1-10 0c0-5 5-8.2 6.7-11.3z" />
              </svg>
              {todaySessions} focus session{todaySessions === 1 ? '' : 's'} today
            </div>
          )}
          <div className="pomo-footer">Durations configurable in Settings</div>
        </div>
      )}
    </div>
  )
}