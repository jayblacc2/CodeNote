// React state ↔ localStorage bridge. The setter is the normal useState
// setter; every change is pushed to the provided persist function. For
// debounced writes (e.g. the 300ms-coalesced snippet map in storage.ts) pass
// the scheduler — it coalesces internally, so no extra timer is needed here.

import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export function usePersistedState<T>(
  initial: T | (() => T),
  save: (value: T) => void
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial)
  const saveRef = useRef(save)
  saveRef.current = save

  // Skip the mount-time write: the init value was just read from localStorage,
  // so persisting it back would be pointless I/O on every app boot.
  const firstRef = useRef(true)
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false
      return
    }
    saveRef.current(value)
  }, [value])

  return [value, setValue]
}