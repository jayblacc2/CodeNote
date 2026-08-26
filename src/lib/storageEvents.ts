// Storage-layer error bridge. Kept separate from storage.ts so the UI layer
// (toast provider) can subscribe without pulling the whole persistence module
// into its import graph, and storage.ts stays a pure read/write module.

type StorageErrorHandler = (message: string) => void

let onStorageError: StorageErrorHandler = () => {}

/** Subscribe to storage-layer failures (e.g. quota exceeded). */
export function setStorageErrorHandler(fn: StorageErrorHandler) {
  onStorageError = fn
}

/** Notify subscribers of a storage failure. */
export function emitStorageError(message: string) {
  onStorageError(message)
}