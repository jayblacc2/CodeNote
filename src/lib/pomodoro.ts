// ── Pomodoro runtime state + audio/notification helpers ─────────────────
// Runtime state (live timer) is persisted separately from Settings so a
// page reload mid-session restores the countdown. Config (durations) lives
// in Settings.pomodoro.

import type { PomodoroSettings } from '../types'

export type PomodoroMode = 'focus' | 'short' | 'long'

export interface PomodoroRun {
  mode: PomodoroMode
  running: boolean
  endAt: number | null // absolute deadline (epoch ms) while running
  rem: number | null // remaining ms while paused; null when at full duration
  completed: number // number of finished focus sessions this run
}

const K_RUN = 'codenote:v1:pomodoro-run'
const K_STATS = 'codenote:v1:pomodoro-stats'

export function loadRun(): PomodoroRun {
  try {
    const raw = JSON.parse(localStorage.getItem(K_RUN) ?? '{}')
    return {
      mode:
        raw?.mode === 'short' || raw?.mode === 'long' || raw?.mode === 'focus'
          ? raw.mode
          : 'focus',
      running: !!raw?.running,
      endAt: typeof raw?.endAt === 'number' ? raw.endAt : null,
      rem: typeof raw?.rem === 'number' ? raw.rem : null,
      completed: typeof raw?.completed === 'number' ? raw.completed : 0,
    }
  } catch {
    return freshRun()
  }
}

export function saveRun(run: PomodoroRun) {
  try {
    localStorage.setItem(K_RUN, JSON.stringify(run))
  } catch {
    /* quota exceeded — non-critical runtime state */
  }
}

export function freshRun(mode: PomodoroMode = 'focus', completed = 0): PomodoroRun {
  return { mode, running: false, endAt: null, rem: null, completed }
}

export function totalMs(mode: PomodoroMode, cfg: PomodoroSettings): number {
  const m = mode === 'focus' ? cfg.focusMin : mode === 'short' ? cfg.shortMin : cfg.longMin
  return m * 60_000
}

export function nextMode(mode: PomodoroMode, completed: number, cfg: PomodoroSettings): PomodoroMode {
  if (mode !== 'focus') return 'focus'
  return (completed + 1) % cfg.sessionsBeforeLong === 0 ? 'long' : 'short'
}

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

let audioCtx: AudioContext | null = null

// Two-tone completion chime synthesized on the fly — no asset files, and
// only ever runs from a user-gesture-originated period (start/reset).
export function playChime() {
  try {
    audioCtx = audioCtx ?? new AudioContext()
    const ctx = audioCtx
    const notes = [523.25, 659.25] // C5 → E5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      osc.connect(gain)
      gain.connect(ctx.destination)
      const t = ctx.currentTime + i * 0.18
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.28, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
      osc.start(t)
      osc.stop(t + 0.85)
    })
  } catch {
    /* audio blocked or unavailable — visual notification still fires */
  }
}

export function notify(title: string, body: string) {
  try {
    if (!('Notification' in window)) return
    if (Notification.permission === 'granted') {
      new Notification(title, { body })
    } else if (Notification.permission === 'default') {
      // Ask silently; the timer completion later will check again
      void Notification.requestPermission().then(p => {
        if (p === 'granted') new Notification(title, { body })
      })
    }
  } catch {
    /* notifications unsupported */
  }
}

// ── Daily focus stats ────────────────────────────────────────────────
// Simple per-day count of completed focus sessions, kept separate from the
// live run state so stats survive resets and setting changes.

export type PomodoroStats = Record<string, number>

export function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function loadStats(): PomodoroStats {
  try {
    const raw = JSON.parse(localStorage.getItem(K_STATS) ?? '{}')
    return typeof raw === 'object' && raw !== null ? raw : {}
  } catch {
    return {}
  }
}

function persistStats(stats: PomodoroStats) {
  try {
    localStorage.setItem(K_STATS, JSON.stringify(stats))
  } catch {
    /* non-critical */
  }
}

/** Record one completed focus session for today; returns the new daily count. */
export function addFocusSession(): number {
  const stats = loadStats()
  const day = todayKey()
  const count = (stats[day] ?? 0) + 1
  stats[day] = count
  persistStats(stats)
  return count
}

export function todaySessions(): number {
  return loadStats()[todayKey()] ?? 0
}