// Pomodoro controller — single source of truth for the timer, shared by the
// topbar widget and the command palette actions.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PomodoroSettings } from '../types'
import {
  loadRun, saveRun, totalMs, nextMode, playChime, notify,
  addFocusSession, todaySessions,
} from '../lib/pomodoro'
import { addFocusRecord } from '../lib/pomodoroHistory'
import type { PomodoroRun, PomodoroMode } from '../lib/pomodoro'

export interface PomodoroApi {
  mode: PomodoroMode
  running: boolean
  completed: number
  remainingMs: number
  totalMs: number
  label: string
  todaySessions: number
  toggle: () => void
  reset: () => void
  skip: () => void
}

const MODE_LABEL: Record<PomodoroMode, string> = {
  focus: 'Focus',
  short: 'Short break',
  long: 'Long break',
}

export function usePomodoro(cfg: PomodoroSettings): PomodoroApi {
  const [run, setRun] = useState<PomodoroRun>(() => loadRun())
  const [now, setNow] = useState(() => Date.now())
  const [daily, setDaily] = useState(() => todaySessions())

  const cfgRef = useRef(cfg)
  cfgRef.current = cfg

  // Persist on meaningful transitions only (never on the 1s tick)
  const commit = useCallback((next: PomodoroRun) => {
    setRun(next)
    saveRun(next)
  }, [])

  // Drift-proof ticking: compare against the stored end timestamp.
  useEffect(() => {
    if (!run.running || run.endAt == null) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [run.running, run.endAt])

  // Re-sync immediately when the tab regains focus (interval was throttled)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    window.addEventListener('focus', onVis)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('focus', onVis)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  // Completion detection (fires exactly once per phase)
  const handledEndAtRef = useRef<number | null>(null)
  useEffect(() => {
    if (!run.running || run.endAt == null) return
    const remaining = run.endAt - now
    if (remaining > 0) {
      handledEndAtRef.current = null
      return
    }
    if (handledEndAtRef.current === run.endAt) return
    handledEndAtRef.current = run.endAt

    const c = cfgRef.current
    const finishedMode = run.mode
    const completed = finishedMode === 'focus' ? run.completed + 1 : run.completed
    const next = nextMode(finishedMode, run.completed, c)
    const autoStart = c.autoStartNext

    playChime()
    if (finishedMode === 'focus') {
      notify('Focus complete', `Time for a ${next === 'long' ? 'long' : 'short'} break — you earned it.`)
      setDaily(addFocusSession())
      addFocusRecord(c.focusMin)
    } else {
      notify('Break over', 'Ready to refocus?')
    }

    commit({
      mode: next,
      running: autoStart,
      endAt: autoStart ? Date.now() + totalMs(next, c) : null,
      rem: null,
      completed,
    })
    setNow(Date.now())
  }, [run.running, run.endAt, run.mode, run.completed, now, commit])

  const remainingMs =
    run.running && run.endAt != null
      ? Math.max(0, run.endAt - now)
      : run.rem ?? totalMs(run.mode, cfg)

  const toggle = useCallback(() => {
    const c = cfgRef.current
    if (run.running) {
      // Pause: freeze the remaining duration
      commit({ ...run, running: false, rem: run.endAt != null ? Math.max(0, run.endAt - now) : null })
    } else if (run.rem != null) {
      // Resume from a paused position
      commit({ ...run, running: true, endAt: Date.now() + run.rem, rem: null })
    } else {
      // Start fresh for the current phase
      commit({ ...run, running: true, endAt: Date.now() + totalMs(run.mode, c), rem: null })
    }
    setNow(Date.now())
  }, [run, now, commit])

  const reset = useCallback(() => {
    commit({ ...run, running: false, endAt: null, rem: null })
    setNow(Date.now())
  }, [run, commit])

  const skip = useCallback(() => {
    const c = cfgRef.current
    const completed = run.mode === 'focus' ? run.completed + 1 : run.completed
    const next = nextMode(run.mode, run.completed, c)
    const autoStart = c.autoStartNext
    playChime()
    commit({
      mode: next,
      running: autoStart,
      endAt: autoStart ? Date.now() + totalMs(next, c) : null,
      rem: null,
      completed,
    })
    setNow(Date.now())
  }, [run, commit])

  return {
    mode: run.mode,
    running: run.running,
    completed: run.completed,
    remainingMs,
    totalMs: totalMs(run.mode, cfg),
    label: MODE_LABEL[run.mode],
    todaySessions: daily,
    toggle,
    reset,
    skip,
  }
}