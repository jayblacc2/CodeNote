// Lightweight toast system: context provider + useToast hook.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconCheck } from './icons'
import { setStorageErrorHandler } from '../lib/storageEvents'

interface ToastItem {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
  action?: ToastAction
  dur: number
  leaving?: boolean
}

export interface ToastAction {
  label: string
  run: () => void
}

type ToastFn = (message: string, kind?: ToastItem['kind'], action?: ToastAction, durationMs?: number) => void

const ToastContext = createContext<ToastFn>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

const TOAST_MS = 2600

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const dismiss = useCallback((id: number) => {
    setItems(prev => prev.map(t => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => setItems(prev => prev.filter(t => t.id !== id)), 260)
  }, [])

  const push = useCallback<ToastFn>((message, kind = 'info', action, durationMs) => {
    if (!message) return
    const id = ++seq.current
    const dur = durationMs ?? TOAST_MS
    setItems(prev => [...prev.slice(-2), { id, message, kind, action, dur }])
    setTimeout(() => dismiss(id), dur)
  }, [dismiss])

  // Surface storage-layer errors (e.g. quota exceeded) as error toasts
  useEffect(() => {
    setStorageErrorHandler(msg => push(msg, 'error'))
    return () => setStorageErrorHandler(() => {})
  }, [push])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-container" role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`toast ${t.kind} ${t.leaving ? 'leaving' : ''}`} style={{ ['--dur' as string]: `${t.dur / 1000}s` }}>
            {t.kind === 'success' && <IconCheck size={15} />}
            <span className="toast-msg">{t.message}</span>
            {t.action && (
              <button className="toast-action" onClick={() => { t.action!.run(); dismiss(t.id) }}>
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
