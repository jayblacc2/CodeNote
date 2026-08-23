// Lightweight toast system: context provider + useToast hook.

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconCheck } from './icons'

interface ToastItem {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
  leaving?: boolean
}

const ToastContext = createContext<(message: string, kind?: ToastItem['kind']) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

const TOAST_MS = 2600

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const push = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    if (!message) return
    const id = ++seq.current
    setItems(prev => [...prev.slice(-2), { id, message, kind }])
    setTimeout(() => {
      setItems(prev => prev.map(t => (t.id === id ? { ...t, leaving: true } : t)))
      setTimeout(() => setItems(prev => prev.filter(t => t.id !== id)), 260)
    }, TOAST_MS)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-container" role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`toast ${t.kind} ${t.leaving ? 'leaving' : ''}`}>
            {t.kind === 'success' && <IconCheck size={15} />}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
