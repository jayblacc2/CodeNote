// Stats dashboard — always computed from existing localStorage snippets,
// no extra persistence. Shows totals, language mix, top tags and a simple
// "snippets per week" timeline.

import { memo, useMemo } from 'react'
import type { StoreApi } from '../hooks/useStore'
import { LANGUAGES } from '../lib/languages'
import { countDue } from '../lib/review'
import { loadRecords, formatRecordDate } from '../lib/pomodoroHistory'
import { IconChartBar, IconTimer } from '../components/icons'

interface Props {
  store: StoreApi
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** Friendly label for a week bucket ending on its Sunday. */
function weekLabel(end: Date): string {
  const start = new Date(end.getTime() - WEEK_MS + 1)
  return `${start.getMonth() + 1}/${start.getDate()}`
}

export const StatsPage = memo(function StatsPage({ store }: Props) {
  const all = useMemo(() => Object.values(store.snippets), [store.snippets])
  const now = useMemo(() => Date.now(), [])

  const byLang = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of all) m.set(s.language, (m.get(s.language) ?? 0) + 1)
    return [...m.entries()]
      .map(([value, count]) => ({ value, label: LANGUAGES.find(l => l.value === value)?.label ?? value, count }))
      .sort((a, b) => b.count - a.count)
  }, [all])

  const byTag = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of all) for (const t of s.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return [...m.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count).slice(0, 10)
  }, [all])

  const byWeek = useMemo(() => {
    const buckets: { label: string; count: number }[] = []
    for (let i = 7; i >= 0; i--) {
      const end = new Date(now - i * WEEK_MS)
      buckets.push({ label: weekLabel(end), count: 0 })
    }
    for (const s of all) {
      const t = Date.parse(s.createdAt)
      if (Number.isNaN(t)) continue
      const idx = Math.floor((now - t) / WEEK_MS)
      if (idx >= 0 && idx < buckets.length) buckets[7 - idx].count += 1
    }
    return buckets
  }, [all, now])

  const maxLang = Math.max(1, ...byLang.map(b => b.count))
  const maxWeek = Math.max(1, ...byWeek.map(b => b.count))
  const due = useMemo(() => countDue(store.snippets, now), [store.snippets, now])

  const pomo = useMemo(() => {
    const records = loadRecords()
    const weekAgo = now - WEEK_MS
    const week = records.filter(r => Date.parse(r.completedAt) >= weekAgo)
    return {
      totalSessions: records.length,
      totalMinutes: records.reduce((a, r) => a + r.durationMin, 0),
      weekSessions: week.length,
      weekMinutes: week.reduce((a, r) => a + r.durationMin, 0),
      recent: records.slice(0, 5),
    }
  }, [now])

  const totals = [
    { label: 'Snippets', value: String(all.length) },
    { label: 'Favorites', value: String(all.filter(s => s.favorite).length) },
    { label: 'Tags', value: String(new Set(all.flatMap(s => s.tags)).size) },
    { label: 'Due for review', value: String(due) },
  ]

  return (
    <main className="page stats-page" aria-labelledby="stats-h1">
      <h1 id="stats-h1" className="sr-only">Stats</h1>

      <div className="stats-head">
        <div>
          <h2 className="stats-title">Your code, in numbers</h2>
          <p className="stats-sub">Totals update automatically as you save snippets.</p>
        </div>
        <IconChartBar size={26} className="stats-hero-icon" />
      </div>

      <div className="stats-grid top-stats">
        {totals.map(t => (
          <div className="stat-box" key={t.label}>
            <div className="stat-num">{t.value}</div>
            <div className="stat-label">{t.label}</div>
          </div>
        ))}
      </div>

      <section className="stat-card stat-card-wide pomo-prod-card" aria-label="Pomodoro productivity">
        <h3>Focus productivity</h3>
        <div className="pomo-prod-stats">
          <div className="stat-box"><div className="stat-num">{pomo.totalSessions}</div><div className="stat-label">Focus sessions</div></div>
          <div className="stat-box"><div className="stat-num">{pomo.weekSessions}</div><div className="stat-label">This week</div></div>
          <div className="stat-box"><div className="stat-num">{pomo.totalMinutes}</div><div className="stat-label">Total minutes</div></div>
          <div className="stat-box"><div className="stat-num">{pomo.weekMinutes}</div><div className="stat-label">This week (min)</div></div>
        </div>

        {pomo.recent.length > 0 ? (
          <div className="history-list">
            {pomo.recent.map(r => (
              <div className="history-row" key={r.id}>
                <span className="history-dot ok" aria-hidden />
                <div className="history-meta">
                  <strong>{formatRecordDate(r.completedAt)}</strong>
                  <span><IconTimer size={11} /> {r.durationMin} min focus</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="stat-card-empty">No focus sessions yet — run a Pomodoro timer and your progress appears here.</p>
        )}
      </section>

      {all.length === 0 ? (
        <div className="empty-state">
          <IconChartBar size={44} />
          <h2>No data yet</h2>
          <p>Create a few snippets and this dashboard will break down your library by language, tag and week.</p>
        </div>
      ) : (
        <div className="stats-cards">
          <section className="stat-card" aria-label="Snippets by language">
            <h3>Snippets by language</h3>
            {byLang.length === 0 ? (
              <p className="stat-card-empty">No snippets with a recognized language.</p>
            ) : (
              <ul className="lang-bars">
                {byLang.map(b => (
                  <li key={b.value} className="lang-bar-row">
                    <span className="lang-bar-label">{b.label}</span>
                    <span className="lang-bar-track" aria-hidden="true">
                      <span className="lang-bar-fill" style={{ width: `${Math.round((b.count / maxLang) * 100)}%` }} />
                    </span>
                    <span className="lang-bar-count">{b.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="stat-card" aria-label="Top tags">
            <h3>Top tags</h3>
            {byTag.length === 0 ? (
              <p className="stat-card-empty">No tags yet — add some on the editor page.</p>
            ) : (
              <div className="tag-cloud">
                {byTag.map(t => (
                  <span className="tag" key={t.tag}>#{t.tag} <b>{t.count}</b></span>
                ))}
              </div>
            )}
          </section>

          <section className="stat-card stat-card-wide" aria-label="Snippets per week">
            <h3>Snippets created per week</h3>
            <div className="week-chart">
              {byWeek.map(w => (
                <div className="week-col" key={w.label} title={`${w.label}: ${w.count}`}>
                  <span className="week-bar" style={{ height: `${Math.max(4, Math.round((w.count / maxWeek) * 100))}%` }} />
                  <span className="week-label">{w.label}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  )
})