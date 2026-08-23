// Promise-based confirm dialog: replaces native window.confirm with the
// app's glass modal so destructive actions stay on-brand and accessible.

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { IconTrash } from './icons'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
}

type PendingRequest = ConfirmOptions & { resolve: (ok: boolean) => void }

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false)

export function useConfirm() {
  return useContext(ConfirmContext)
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<PendingRequest | null>(null)

  const ask = useCallback(
    (o: ConfirmOptions) => new Promise<boolean>(resolve => setRequest({ ...o, resolve })),
    [],
  )

  const close = useCallback(
    (ok: boolean) => {
      request?.resolve(ok)
      setRequest(null)
    },
    [request],
  )

  useEffect(() => {
    if (!request) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [request, close])

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {request && (
        <div className="modal-backdrop" onClick={() => close(false)}>
          <div
            className="modal-card card confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby={request.message ? 'confirm-message' : undefined}
            onClick={e => e.stopPropagation()}
          >
            <div className="confirm-head">
              <span className="confirm-glyph" aria-hidden><IconTrash size={16} /></span>
              <div>
                <h2 id="confirm-title">{request.title}</h2>
                {request.message && (
                  <p id="confirm-message" className="muted">{request.message}</p>
                )}
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn btn-ghost" autoFocus onClick={() => close(false)}>
                {request.cancelLabel ?? 'Cancel'}
              </button>
              <button className="btn btn-danger" onClick={() => close(true)}>
                {request.confirmLabel ?? 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
