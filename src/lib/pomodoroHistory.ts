// ── Pomodoro session history ─────────────────────────────────────────
// Every completed focus phase becomes one record. This is a simple,
// append-only log used by the Stats page to track focus productivity.

export interface PomodoroRecord {
  id: string
  durationMin: number
  completedAt: string // ISO — when the focus phase finished
}

const K_RECORDS = 'codenote:v1:pomodoro-records'

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function loadRecords(): PomodoroRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(K_RECORDS) ?? '[]')
    if (!Array.isArray(raw)) return []
    const records = raw.filter(
      (r): r is PomodoroRecord =>
        !!r &&
        typeof r.id === 'string' &&
        typeof r.completedAt === 'string' &&
        typeof r.durationMin === 'number',
    )
    return records.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
  } catch {
    return []
  }
}

function persist(records: PomodoroRecord[]) {
  try {
    localStorage.setItem(K_RECORDS, JSON.stringify(records))
  } catch {
    /* quota exceeded — non-critical history data */
  }
}

/** Sessions whose focus timer actually ran to completion. */
export function addFocusRecord(durationMin: number): void {
  const records = loadRecords()
  records.push({ id: newId(), durationMin, completedAt: new Date().toISOString() })
  persist(records)
}

/** Wholesale replace (used by backup import). */
export function replaceAllRecords(records: PomodoroRecord[]): void {
  persist(records.filter(r => !!r && typeof r.id === 'string'))
}

/** Compact "Aug 25, 2026 · 2:15 PM" formatting for a record. */
export function formatRecordDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const date = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return `${date} · ${time}`
}
