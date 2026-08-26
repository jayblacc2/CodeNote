import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Snippet } from '../types'
import { SnippetCard } from '../components/SnippetCard'
import { LANGUAGES } from '../lib/languages'
import { IconSearch, IconPlus, IconStar, IconArrowUpDown, IconX } from '../components/icons'
import type { StoreApi } from '../hooks/useStore'
import { useMediaQuery } from '../hooks/useMediaQuery'

type SortKey = 'updated' | 'created' | 'title' | 'favorite'

const PAGE_DESKTOP = 6
const PAGE_MOBILE = 4
const MOBILE_QUERY = '(max-width: 640px)'

interface Props {
  store: StoreApi
  onOpen: (id: string) => void
}

export const LibraryPage = memo(function LibraryPage({ store, onOpen }: Props) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [langFilter, setLangFilter] = useState<string>('all')
  const [tagFilter, setTagFilter] = useState<string>('all')
  const [favOnly, setFavOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>('updated')

  // Page size is viewport-dependent: 6 cards per page on desktop, 4 on mobile.
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const pageSize = isMobile ? PAGE_MOBILE : PAGE_DESKTOP
  const [limit, setLimit] = useState(pageSize)

  // Reset to a full first page whenever the filter/sort/viewport changes, so a
  // shrinking result set never leaves the user stranded on a sparse page.
  useEffect(() => {
    setLimit(pageSize)
  }, [pageSize, query, langFilter, tagFilter, favOnly, sort])

  const createNew = () => {
    const s = store.createNewSnippet()
    onOpen(s.id)
  }

  // Focus search with "/" (N is handled globally in App)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const all = useMemo(() => Object.values(store.snippets), [store.snippets])

  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of all) for (const t of s.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return m
  }, [all])

  const filtered = useMemo(() => {
    let list = all
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter(s =>
        s.title.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q) ||
        s.tags.some(t => t.includes(q)),
      )
    }
    if (langFilter !== 'all') list = list.filter(s => s.language === langFilter)
    if (tagFilter !== 'all') list = list.filter(s => s.tags.includes(tagFilter))
    if (favOnly) list = list.filter(s => s.favorite)

    const by: Record<SortKey, (a: Snippet, b: Snippet) => number> = {
      updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      created: (a, b) => b.createdAt.localeCompare(a.createdAt),
      title: (a, b) => a.title.localeCompare(b.title),
      favorite: (a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt),
    }
    return [...list].sort(by[sort])
  }, [all, query, langFilter, tagFilter, favOnly, sort])

  const favorites = filtered.filter(s => s.favorite)
  const rest = filtered.filter(s => !s.favorite)
  const pinnedVisible = favorites.length > 0 && (sort === 'updated' || sort === 'created')

  const restVisible = rest.slice(0, limit)
  const restHidden = rest.length - restVisible.length
  const loadMore = () => setLimit(l => l + pageSize)

  const pagerBtn = restHidden > 0 ? (
    <button className="load-more" onClick={loadMore} aria-label="Load more snippets">
      <IconPlus size={13} /> Load {isMobile ? PAGE_MOBILE : PAGE_DESKTOP} more
      <span className="lm-count">+{restHidden}</span>
    </button>
  ) : null

  return (
    <div className="page">
      <div className="library-head">
        <h1 className="library-title">Library</h1>
        <span className="library-count">{filtered.length} of {all.length}</span>
        <span className="spacer" />
        <div className="search-wrap">
          <IconSearch size={15} />
          <input
            ref={searchRef}
            className="search-input"
            placeholder="Search title, notes, code…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search snippets"
          />
          <kbd className="search-kbd" aria-hidden="true">/</kbd>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-row">
        <button
          className={`filter-chip ${favOnly ? 'active' : ''}`}
          onClick={() => setFavOnly(v => !v)}
          title="Show pinned only"
        >
          <IconStar size={12} filled={favOnly} /> Pinned
        </button>
        <select
          className="select-mini"
          value={langFilter}
          onChange={e => setLangFilter(e.target.value)}
          aria-label="Filter by language"
        >
          <option value="all">All languages</option>
          {LANGUAGES.map(l => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
        <span className="sort-wrap">
          <IconArrowUpDown size={13} />
          <select
            className="select-mini sort-select"
            value={sort}
            onChange={e => setSort(e.target.value as SortKey)}
            aria-label="Sort snippets"
          >
            <option value="updated">Recently edited</option>
            <option value="created">Recently created</option>
            <option value="favorite">Pinned first</option>
            <option value="title">Title A–Z</option>
          </select>
        </span>
        {[...tagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([tag, count]) => (
          <button
            key={tag}
            className={`filter-chip ${tagFilter === tag ? 'active' : ''}`}
            onClick={() => setTagFilter(tagFilter === tag ? 'all' : tag)}
          >
            #{tag} <span className="cnt">{count}</span>
          </button>
        ))}
        {pagerBtn}
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="empty-state">
            {all.length === 0 ? (
              <>
                <div className="empty-illustration" aria-hidden>
                  <svg viewBox="0 0 360 170" role="img">
                    <defs>
                      <linearGradient id="eo-acc" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="var(--accent)" />
                        <stop offset="1" stopColor="var(--cyan)" />
                      </linearGradient>
                      <radialGradient id="eo-glow" cx="0.5" cy="0.45" r="0.62">
                        <stop offset="0" stopColor="var(--accent)" stopOpacity="0.3" />
                        <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                      </radialGradient>
                    </defs>

                    <rect x="0" y="0" width="360" height="170" fill="url(#eo-glow)" />

                    {/* orbit constellation */}
                    <g className="eo-float eo-slow">
                      <g transform="rotate(-12 180 80)">
                        <ellipse cx="180" cy="80" rx="126" ry="42" fill="none" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="3 7" />
                        <circle cx="180" cy="38" r="3" fill="var(--cyan)" />
                        <circle cx="306" cy="80" r="2.4" fill="var(--accent)" />
                      </g>
                    </g>

                    {/* code window */}
                    <g className="eo-float">
                      <rect x="92" y="40" width="176" height="92" rx="14" fill="var(--bg-card)" stroke="var(--border-strong)" strokeWidth="1.2" />
                      <rect x="92" y="40" width="176" height="92" rx="14" fill="url(#eo-acc)" opacity="0.06" />
                      <g>
                        <circle cx="107" cy="54" r="3" fill="var(--red)" />
                        <circle cx="117" cy="54" r="3" fill="var(--amber)" />
                        <circle cx="127" cy="54" r="3" fill="var(--green)" />
                      </g>
                      <rect x="108" y="69" width="92" height="7" rx="3.5" fill="var(--accent)" opacity="0.85" />
                      <rect x="108" y="83" width="128" height="7" rx="3.5" fill="var(--border-strong)" />
                      <rect x="108" y="97" width="58" height="7" rx="3.5" fill="var(--cyan)" opacity="0.8" />
                      <rect x="108" y="111" width="104" height="7" rx="3.5" fill="var(--border-strong)" />
                      <rect x="216" y="111" width="3" height="7" fill="var(--cyan)" className="eo-caret" />
                    </g>

                    {/* sparkles */}
                    <g className="eo-float eo-slow">
                      <path d="M70 28l2.8 6.4 6.4 2.8-6.4 2.8L70 46.4l-2.8-6.4-6.4-2.8 6.4-2.8z" fill="var(--accent)" />
                      <path d="M292 118l2.3 5.2 5.2 2.3-5.2 2.3-2.3 5.2-2.3-5.2-5.2-2.3 5.2-2.3z" fill="var(--cyan)" opacity="0.9" />
                      <circle cx="244" cy="26" r="2" fill="var(--text-3)" />
                      <circle cx="58" cy="134" r="1.8" fill="var(--text-3)" />
                      <circle cx="320" cy="44" r="1.6" fill="var(--text-3)" />
                    </g>

                    {/* floating tag */}
                    <g className="eo-float eo-tag">
                      <rect x="272" y="30" width="48" height="30" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
                      <text x="296" y="50" fontFamily="var(--font-mono)" fontSize="13" fill="var(--accent)" textAnchor="middle">{'</>'}</text>
                    </g>
                  </svg>
                </div>
                <h3>Your library is empty</h3>
                <p>
                  Paste any code snippet — formatting, language detection and syntax highlighting happen automatically.
                  Add notes to turn it into a learning resource.
                </p>
                <button className="btn btn-primary" onClick={createNew}><IconPlus size={15} /> Create your first snippet</button>
                <p className="muted" style={{ fontSize: 12 }} aria-hidden="true">
                  Press <kbd>N</kbd> to create a new snippet · <kbd>/</kbd> to search
                </p>
              </>
            ) : (
              <>
                <h3>No matches</h3>
                <p>Nothing matches your current filters.</p>
                <div className="active-filter-bar">
                  {query && (
                    <span className="filter-pill">
                      <IconSearch size={11} /> "{query}" <button className="pill-x" onClick={() => setQuery('')} title="Clear search" aria-label="Clear search"><IconX size={11} /></button>
                    </span>
                  )}
                  {favOnly && (
                    <span className="filter-pill"><IconStar size={11} filled /> Pinned <button className="pill-x" onClick={() => setFavOnly(false)} title="Unpin filter" aria-label="Unpin filter"><IconX size={11} /></button></span>
                  )}
                  {langFilter !== 'all' && (
                    <span className="filter-pill">{LANGUAGES.find(l => l.value === langFilter)?.label ?? langFilter} <button className="pill-x" onClick={() => setLangFilter('all')} title="Remove language filter" aria-label="Remove language filter"><IconX size={11} /></button></span>
                  )}
                  {tagFilter !== 'all' && (
                    <span className="filter-pill">#{tagFilter} <button className="pill-x" onClick={() => setTagFilter('all')} title="Remove tag filter" aria-label="Remove tag filter"><IconX size={11} /></button></span>
                  )}
                </div>
                <button className="btn btn-secondary" onClick={() => { setQuery(''); setTagFilter('all'); setLangFilter('all'); setFavOnly(false) }}>
                  <IconX size={14} /> Clear all filters
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {pinnedVisible && (
            <>
              <div className="pinned-label"><IconStar size={11} filled /> Pinned</div>
              <div className="snippet-grid" style={{ marginBottom: 24 }}>
                {favorites.map((s, i) => <SnippetCard
                  key={s.id}
                  snippet={s}
                  style={{ ['--i' as string]: i } as React.CSSProperties}
                  onOpen={onOpen} onToggleFavorite={store.toggleFavorite} onDelete={store.deleteSnippet} onRestore={store.restoreSnippet}
                />)}
              </div>
            </>
          )}
          <div className="snippet-grid">
            {restVisible.map((s, i) => <SnippetCard
              key={s.id}
              snippet={s}
              style={{ ['--i' as string]: i } as React.CSSProperties}
              onOpen={onOpen} onToggleFavorite={store.toggleFavorite} onDelete={store.deleteSnippet} onRestore={store.restoreSnippet}
            />)}
          </div>
          {pagerBtn && <div className="pager-bottom">{pagerBtn}</div>}
        </>
      )}
    </div>
  )
})

