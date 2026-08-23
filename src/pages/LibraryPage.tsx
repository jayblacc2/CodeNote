import { useEffect, useMemo, useRef, useState } from 'react'
import type { Snippet } from '../types'
import { SnippetCard } from '../components/SnippetCard'
import { LANGUAGES } from '../lib/languages'
import { IconSearch, IconPlus, IconStar } from '../components/icons'
import type { StoreApi } from '../hooks/useStore'

type SortKey = 'updated' | 'created' | 'title' | 'favorite'

interface Props {
  store: StoreApi
  onOpen: (id: string) => void
}

export function LibraryPage({ store, onOpen }: Props) {
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [langFilter, setLangFilter] = useState<string>('all')
  const [tagFilter, setTagFilter] = useState<string>('all')
  const [favOnly, setFavOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>('updated')

  // Focus search with "/"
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

  const createNew = () => {
    const s = store.createNewSnippet()
    onOpen(s.id)
  }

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
            placeholder="Search title, notes, code…  ( / )"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search snippets"
          />
        </div>
        <button className="btn btn-primary" onClick={createNew}>
          <IconPlus size={15} /> <span className="label">New snippet</span>
        </button>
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
        <select
          className="select-mini"
          value={sort}
          onChange={e => setSort(e.target.value as SortKey)}
          aria-label="Sort snippets"
        >
          <option value="updated">Recently edited</option>
          <option value="created">Recently created</option>
          <option value="favorite">Pinned first</option>
          <option value="title">Title A–Z</option>
        </select>
        {[...tagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([tag, count]) => (
          <button
            key={tag}
            className={`filter-chip ${tagFilter === tag ? 'active' : ''}`}
            onClick={() => setTagFilter(tagFilter === tag ? 'all' : tag)}
          >
            #{tag} <span className="cnt">{count}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="empty-state">
            {all.length === 0 ? (
              <>
                <h3>Your library is empty</h3>
                <p>
                  Paste any code snippet — formatting, language detection and syntax highlighting happen automatically.
                  Add notes to turn it into a learning resource.
                </p>
                <button className="btn btn-primary" onClick={createNew}><IconPlus size={15} /> Create your first snippet</button>
                <p className="muted" style={{ fontSize: 12 }}>
                  Press <kbd>N</kbd> to create a new snippet · <kbd>/</kbd> to search
                </p>
              </>
            ) : (
              <>
                <h3>No matches</h3>
                <p>Nothing matches your current filters. Try clearing the search or tag filter.</p>
                <button className="btn btn-secondary" onClick={() => { setQuery(''); setTagFilter('all'); setLangFilter('all'); setFavOnly(false) }}>
                  Clear all filters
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
                {favorites.map(s => <SnippetCard key={s.id} snippet={s} onOpen={onOpen} onToggleFavorite={store.toggleFavorite} onDelete={store.deleteSnippet} />)}
              </div>
            </>
          )}
          <div className="snippet-grid">
            {rest.map(s => <SnippetCard key={s.id} snippet={s} onOpen={onOpen} onToggleFavorite={store.toggleFavorite} onDelete={store.deleteSnippet} />)}
          </div>
        </>
      )}
    </div>
  )
}

