import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from './hooks/useStore'
import { LibraryPage } from './pages/LibraryPage'
import { EditorPage } from './pages/EditorPage'
import { SettingsPage } from './pages/SettingsPage'
import { ReviewPage } from './pages/ReviewPage'
import { StatsPage } from './pages/StatsPage'
import { useToast } from './components/toast'
import { CommandPalette, MOD_KEY } from './components/CommandPalette'
import { PomodoroTimer } from './components/PomodoroTimer'
import { ShortcutHelp } from './components/ShortcutHelp'
import { usePomodoro } from './hooks/usePomodoro'
import { countDue } from './lib/review'
import { IconPlus, IconSettings, IconSun, IconMoon, IconCommand, IconLibrary, IconBrain, IconChartBar, IconMenu, IconX } from './components/icons'

export type Route = { name: 'library' } | { name: 'editor'; id: string } | { name: 'settings' } | { name: 'review' } | { name: 'stats' }

function parseRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (hash.startsWith('editor/')) return { name: 'editor', id: hash.slice('editor/'.length) }
  if (hash.startsWith('settings')) return { name: 'settings' }
  if (hash.startsWith('review')) return { name: 'review' }
  if (hash.startsWith('stats')) return { name: 'stats' }
  return { name: 'library' }
}

export function App() {
  const store = useStore()
  const toast = useToast()
  const [route, setRoute] = useState<Route>(() => parseRoute())
  const [cmdkOpen, setCmdkOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [navMenuOpen, setNavMenuOpen] = useState(false)
  const pomodoro = usePomodoro(store.settings.pomodoro)
  const dueCount = useMemo(() => countDue(store.snippets), [store.snippets])

  // Hash routing
  useEffect(() => {
    const onHash = () => setRoute(parseRoute())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const navigate = useCallback((r: Route) => {
    if (r.name === 'editor') window.location.hash = `#/editor/${r.id}`
    else if (r.name === 'settings') window.location.hash = '#/settings'
    else if (r.name === 'review') window.location.hash = '#/review'
    else if (r.name === 'stats') window.location.hash = '#/stats'
    else window.location.hash = '#/'
    setRoute(r)
  }, [])

  // Stable callbacks so memoized pages can skip re-renders on timer ticks
  const openEditor = useCallback((id: string) => navigate({ name: 'editor', id }), [navigate])
  const backToLibrary = useCallback(() => navigate({ name: 'library' }), [navigate])

  // Close the mobile nav dropdown on outside click or Escape
  const navWrapRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!navMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (navWrapRef.current && !navWrapRef.current.contains(e.target as Node)) setNavMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [navMenuOpen])

  // Theme application (also responds to system changes)
  useEffect(() => {
    const apply = () => {
      const m = store.settings.theme.mode
      const dark = m === 'dark' || (m === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [store.settings.theme.mode])

  // Global shortcut: N → new snippet
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      if (e.key.toLowerCase() === 'n' && !typing && !e.metaKey && !e.ctrlKey) {
        if (route.name !== 'settings') {
          const s = store.createNewSnippet()
          navigate({ name: 'editor', id: s.id })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.name, store, navigate])

  // Global shortcut: ? → keyboard shortcuts reference (never while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      if (e.key === '?' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setHelpOpen(true)
      }
      if (e.key.toLowerCase() === 'r' && !typing && !e.metaKey && !e.ctrlKey) {
        if (route.name !== 'editor') navigate({ name: 'review' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [route.name, navigate])

  const toggleTheme = () => {
    const mode = store.settings.theme.mode
    const dark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    store.updateSettings({ theme: { mode: dark ? 'light' : 'dark' } })
  }

  const darkNow = (() => {
    const m = store.settings.theme.mode
    return m === 'dark' || (m === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  })()

  return (
    <div className="app-shell">
      <header className="topbar" aria-label="CodeNote">
        <div className="brand">
          <svg width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden>
            <rect width="64" height="64" rx="12" fill="#0c0e12" />
            <path d="M24 20 L12 32 L24 44" stroke="#b026ff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M40 20 L52 32 L40 44" stroke="#00f0ff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="brand-name">CodeNote</span>
        </div>
        <nav className="nav-tabs" aria-label="Main">
          <button
            className={`nav-tab ${route.name === 'library' ? 'active' : ''}`}
            onClick={() => route.name !== 'library' && navigate({ name: 'library' })}
            aria-label="Library"
            title="Library"
          >
            <IconLibrary size={15} />
            <span className="nav-tab-label">Library</span>
          </button>
          <button
            className={`nav-tab nav-tab-review ${route.name === 'review' ? 'active' : ''}`}
            onClick={() => route.name !== 'review' && navigate({ name: 'review' })}
            aria-label={`Review flashcards${dueCount > 0 ? `, ${dueCount} due` : ''}`}
            title={`Review flashcards${dueCount > 0 ? ` — ${dueCount} due` : ''}`}
          >
            <IconBrain size={15} />
            <span className="nav-tab-label">Review</span>
            {dueCount > 0 && <span className="nav-badge" aria-hidden="true">{dueCount > 99 ? '99+' : dueCount}</span>}
          </button>
          <button
            className={`nav-tab ${route.name === 'stats' ? 'active' : ''}`}
            onClick={() => route.name !== 'stats' && navigate({ name: 'stats' })}
            aria-label="Stats"
            title="Stats dashboard"
          >
            <IconChartBar size={15} />
            <span className="nav-tab-label">Stats</span>
          </button>
          <button
            className={`nav-tab ${route.name === 'settings' ? 'active' : ''}`}
            onClick={() => route.name !== 'settings' && navigate({ name: 'settings' })}
            aria-label="Settings"
            title="Settings"
          >
            <IconSettings size={15} />
            <span className="nav-tab-label">Settings</span>
          </button>
        </nav>
        <div className="topbar-spacer" />
        <button
          className="cmdk-trigger"
          onClick={() => setCmdkOpen(true)}
          title="Command palette"
          aria-label="Open command palette"
        >
          <IconCommand size={14} />
          <span className="cmdk-key">{MOD_KEY} K</span>
        </button>
        <PomodoroTimer timer={pomodoro} sessionsBeforeLong={store.settings.pomodoro.sessionsBeforeLong} />
        {route.name !== 'settings' && (
          <button
            className="btn btn-primary"
            onClick={() => {
              const s = store.createNewSnippet()
              navigate({ name: 'editor', id: s.id })
            }}
            aria-label="New snippet"
            title="New snippet"
          >
            <IconPlus size={15} /> <span className="label">New</span>
          </button>
        )}
        <button className="icon-btn theme-btn" onClick={toggleTheme} title="Toggle light / dark" aria-label="Toggle theme">
          {darkNow ? <IconSun size={17} /> : <IconMoon size={17} />}
        </button>
        <div className="nav-menu-wrap" ref={navWrapRef}>
          <button
            className={`icon-btn nav-menu-btn ${navMenuOpen ? 'active' : ''}`}
            onClick={() => setNavMenuOpen(o => !o)}
            aria-label="Open navigation menu"
            aria-expanded={navMenuOpen}
            title="Menu"
          >
            {navMenuOpen ? <IconX size={17} /> : <IconMenu size={17} />}
          </button>
          {navMenuOpen && (
            <div className="nav-dropdown" role="menu" aria-label="Main">
              <button
                role="menuitem"
                className={`nav-dropdown-item ${route.name === 'library' ? 'active' : ''}`}
                onClick={() => { setNavMenuOpen(false); navigate({ name: 'library' }) }}
              >
                <IconLibrary size={16} />
                <span>Library</span>
              </button>
              <button
                role="menuitem"
                className={`nav-dropdown-item ${route.name === 'review' ? 'active' : ''}`}
                onClick={() => { setNavMenuOpen(false); navigate({ name: 'review' }) }}
              >
                <IconBrain size={16} />
                <span>Review</span>
                {dueCount > 0 && <span className="nav-badge" aria-hidden="true">{dueCount > 99 ? '99+' : dueCount}</span>}
              </button>
              <button
                role="menuitem"
                className={`nav-dropdown-item ${route.name === 'stats' ? 'active' : ''}`}
                onClick={() => { setNavMenuOpen(false); navigate({ name: 'stats' }) }}
              >
                <IconChartBar size={16} />
                <span>Stats</span>
              </button>
              <button
                role="menuitem"
                className={`nav-dropdown-item ${route.name === 'settings' ? 'active' : ''}`}
                onClick={() => { setNavMenuOpen(false); navigate({ name: 'settings' }) }}
              >
                <IconSettings size={16} />
                <span>Settings</span>
              </button>
              <button
                role="menuitem"
                className="nav-dropdown-item"
                onClick={() => { setNavMenuOpen(false); setCmdkOpen(true) }}
              >
                <IconCommand size={16} />
                <span>Command palette</span>
                <span className="cmdk-key-mini">{MOD_KEY} K</span>
              </button>
              <div className="nav-dropdown-sep" role="separator" />
              <button
                role="menuitem"
                className="nav-dropdown-item"
                onClick={() => { setNavMenuOpen(false); toggleTheme() }}
              >
                {darkNow ? <IconSun size={16} /> : <IconMoon size={16} />}
                <span>{darkNow ? 'Light mode' : 'Dark mode'}</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="route-fade" key={`${route.name}:${route.name === 'editor' ? route.id : ''}`}>
        {route.name === 'library' && (
          <LibraryPage store={store} onOpen={openEditor} />
        )}
        {route.name === 'editor' && (
          <EditorPage id={route.id} store={store} onBack={backToLibrary} />
        )}
        {route.name === 'settings' && <SettingsPage store={store} />}
        {route.name === 'review' && <ReviewPage store={store} onOpen={openEditor} />}
        {route.name === 'stats' && <StatsPage store={store} />}
      </div>

      <CommandPalette
        store={store}
        open={cmdkOpen}
        onChange={setCmdkOpen}
        navigate={navigate}
        toggleTheme={toggleTheme}
        darkNow={darkNow}
        pomodoro={pomodoro}
        onShowHelp={() => setHelpOpen(true)}
      />
      <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}