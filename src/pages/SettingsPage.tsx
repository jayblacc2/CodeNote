import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { Settings, ThemeMode, PomodoroSettings } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { exportBackup, importBackup, storageStats, wipeAllData } from '../lib/storage'
import { useToast } from '../components/toast'
import { useConfirm } from '../components/confirm'
import { useAuth } from '../components/auth'
import { fetchAiQuota } from '../lib/ai'
import { timeAgo } from '../lib/utils'
import {
  IconShield, IconCheck, IconMonitor,
  IconDownload, IconUpload, IconX, IconSun, IconMoon, IconTimer, IconRotateCcw, IconTrash,
} from '../components/icons'
import type { StoreApi } from '../hooks/useStore'

interface Props {
  store: StoreApi
}

type AiQuotaStatus =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ok'; remaining: number; limit: number }
  | { state: 'error'; message: string }

const THEME_OPTIONS: { value: ThemeMode; label: string; hint: string }[] = [
  { value: 'system', label: 'System', hint: 'Follows your OS' },
  { value: 'dark', label: 'Dark', hint: 'Deep Space' },
  { value: 'light', label: 'Light', hint: 'Paper Ink' },
]

export const SettingsPage = memo(function SettingsPage({ store }: Props) {
  const { settings, updateSettings } = store
  const toast = useToast()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const auth = useAuth()
  const [signInEmail, setSignInEmail] = useState('')
  const [signInBusy, setSignInBusy] = useState(false)
  const [signInMessage, setSignInMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [aiQuota, setAiQuota] = useState<AiQuotaStatus>({ state: 'idle' })
  const [stats] = useState(() => storageStats())
  const pm = { ...DEFAULT_SETTINGS.pomodoro, ...settings.pomodoro }

  const update = (patch: Partial<Settings>) => updateSettings(patch)

  // Number inputs emit strings; normalize to a sane integer range
  const clamp = (v: string) => Math.max(1, parseInt(v, 10) || 1)
  const updatePomodoro = (patch: Partial<PomodoroSettings>) =>
    updateSettings({ pomodoro: { ...pm, ...patch } })

  // ── Trash (deleted snippets) ─────────────────────────────────────
  const trashItems = useMemo(
    () => Object.values(store.trashed).sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? '')),
    [store.trashed],
  )
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const allSelected = trashItems.length > 0 && trashItems.every(s => selected.has(s.id))
  const toggleSelected = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(trashItems.map(s => s.id)))

  const setTrashRetention = (days: string) =>
    updateSettings({ trashRetentionDays: clamp(days) })

  const restoreMany = (ids: string[]) => {
    if (!ids.length) return
    store.restoreTrashedSnippets(ids)
    setSelected(new Set())
    toast(ids.length === 1 ? 'Snippet restored' : `${ids.length} snippets restored`, 'success')
  }

  const purgeMany = async (ids: string[]) => {
    if (!ids.length) return
    const ok = await confirm({
      title: ids.length === 1 ? 'Delete this snippet forever?' : `Delete ${ids.length} snippets forever?`,
      message: 'The selected snippet(s) will be permanently erased. This cannot be undone.',
      confirmLabel: 'Delete forever',
    })
    if (!ok) return
    store.purgeTrashedSnippets(ids)
    setSelected(new Set())
    toast(ids.length === 1 ? 'Snippet deleted forever' : `${ids.length} snippets deleted forever`, 'success')
  }

  const emptyTrashNow = async () => {
    const ok = await confirm({
      title: 'Empty the trash?',
      message: 'Every trashed snippet will be permanently erased. This cannot be undone.',
      confirmLabel: 'Empty trash',
    })
    if (!ok) return
    store.emptyTrash()
    setSelected(new Set())
    toast('Trash emptied', 'success')
  }

  const refreshAiQuota = async () => {
    setAiQuota({ state: 'loading' })
    const r = await fetchAiQuota()
    if (r.ok && r.remainingToday !== undefined && r.dailyLimit !== undefined) {
      setAiQuota({ state: 'ok', remaining: r.remainingToday, limit: r.dailyLimit })
    } else {
      setAiQuota({ state: 'error', message: r.error || 'Could not check AI status.' })
    }
  }

  useEffect(() => {
    if (auth.email) {
      refreshAiQuota()
    } else {
      setAiQuota({ state: 'idle' })
    }
  }, [auth.email])

  const onMagicLink = async () => {
    setSignInBusy(true)
    setSignInMessage(null)
    const res = await auth.signInWithEmail(signInEmail)
    setSignInBusy(false)
    if (res.ok) {
      setSignInMessage({ kind: 'ok', text: `Magic link sent to ${signInEmail.trim()} — open it in this browser to sign in.` })
    } else {
      setSignInMessage({ kind: 'error', text: res.error || 'Could not send magic link.' })
    }
  }

  const onGoogle = async () => {
    setSignInBusy(true)
    setSignInMessage(null)
    const res = await auth.signInWithGoogle()
    setSignInBusy(false)
    if (!res.ok) setSignInMessage({ kind: 'error', text: res.error || 'Could not start Google sign-in.' })
  }

  const onExport = () => {
    exportBackup()
    toast('Backup downloaded', 'success')
  }

  const onImportFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const ok = importBackup(String(reader.result ?? ''))
      if (ok) {
        toast('Backup restored — reloading…', 'success')
        setTimeout(() => location.reload(), 900)
      } else {
        toast('Invalid backup file', 'error')
      }
    }
    reader.readAsText(file)
  }

  const onWipe = async () => {
    const ok = await confirm({
      title: 'Erase all CodeNote data?',
      message:
        'This permanently deletes every snippet, note, version history and setting stored in this browser. Export a backup first if you might need it.',
      confirmLabel: 'Erase everything',
    })
    if (!ok) return
    wipeAllData()
    location.reload()
  }

  return (
    <div className="page settings-wrap">
      <h1 className="sr-only">Settings</h1>
      {/* ── Appearance ── */}
      <section className="card settings-section">
        <h2>Appearance</h2>
        <p className="section-sub">Choose a theme tuned for comfortable long code-reading sessions. Persisted locally.</p>
        <div className="theme-options">
          {THEME_OPTIONS.map(o => {
            const active = settings.theme.mode === o.value
            return (
              <button
                key={o.value}
                className={`theme-option ${active ? 'active' : ''}`}
                onClick={() => update({ theme: { mode: o.value } })}
                aria-pressed={active}
              >
                <span className={`theme-preview prv-${o.value}`}>
                  <span className="tp-chrome"><i /><i /><i /></span>
                  <span className="tp-lines">
                    <span className="tp-line" style={{ width: '80%' }} />
                    <span className="tp-line" style={{ width: '95%' }} />
                    <span className="tp-line" style={{ width: '58%' }} />
                  </span>
                </span>
                {active && (
                  <span className="theme-check" aria-hidden><IconCheck size={11} /></span>
                )}
                <span className="theme-option-row">
                  <IconMonitor size={13} />
                  <span className="theme-option-label">
                    <strong>{o.label}</strong>
                    <em>{o.hint}</em>
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* ── AI ── */}
      <section className="card settings-section">
        <h2>AI Refactoring</h2>
        <p className="section-sub">
          Built-in AI — <strong>no API key needed on your device</strong>. Requests go through CodeNote's secure serverless
          proxy, which holds the AI key on the server and forwards your snippet to your AI provider.
        </p>

        {!auth.configured ? (
          <div className="privacy-note" style={{ marginTop: 0 }}>
            <IconShield size={16} />
            <span>
              AI sign-in isn't configured yet. Set <code className="mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="mono">VITE_SUPABASE_ANON_KEY</code> in your deployment environment and redeploy.
            </span>
          </div>
        ) : !auth.ready ? (
          <div className="ai-actions" style={{ marginTop: 0 }}><span className="ai-spinner" /> Checking sign-in…</div>
        ) : auth.email ? (
          <>
            <div className="field">
              <label>Signed in account</label>
              <div className="auth-account-row">
                <span className="mono" style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{auth.email}</span>
                <span className="spacer" />
                <button className="btn btn-ghost btn-xs" onClick={() => auth.signOut()}>Sign out</button>
              </div>
            </div>
            <div className="ai-actions" style={{ marginTop: 0 }}>
              <button className="btn btn-secondary" onClick={refreshAiQuota} disabled={aiQuota.state === 'loading'}>
                {aiQuota.state === 'loading' ? <span className="ai-spinner" /> : null}
                {aiQuota.state === 'loading' ? 'Checking…' : 'Refresh AI status'}
              </button>
            </div>
            {aiQuota.state === 'ok' && (
              <div className="status-row">
                <span className={`status-dot ${aiQuota.remaining > 0 ? 'ok' : 'pending'}`} />
                <span>{aiQuota.remaining} of {aiQuota.limit} AI refactors remaining today</span>
              </div>
            )}
            {aiQuota.state === 'error' && (
              <div className="status-row">
                <span className="status-dot err" />
                <span>{aiQuota.message}</span>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="field">
              <label htmlFor="ai-signin-email">Email (magic link)</label>
              <input
                id="ai-signin-email"
                className="input"
                type="email"
                placeholder="you@example.com"
                value={signInEmail}
                autoComplete="email"
                onChange={e => setSignInEmail(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !signInBusy && signInEmail.trim()) onMagicLink() }}
              />
              <span className="hint">A free account protects the built-in AI from abuse and includes a daily allowance. No password needed.</span>
            </div>
            <div className="ai-actions" style={{ marginTop: 0 }}>
              <button className="btn btn-primary" onClick={onMagicLink} disabled={signInBusy || !signInEmail.trim()}>
                {signInBusy ? <span className="ai-spinner" /> : null}
                {signInBusy ? 'Please wait…' : 'Send magic link'}
              </button>
              <button className="btn btn-secondary" onClick={onGoogle} disabled={signInBusy}>Continue with Google</button>
            </div>
            {signInMessage && (
              <div className="status-row">
                <span className={`status-dot ${signInMessage.kind === 'ok' ? 'ok' : 'err'}`} />
                <span>{signInMessage.text}</span>
              </div>
            )}
          </>
        )}

        <div className="privacy-note">
          <IconShield size={16} />
          <span>
            Privacy note: snippets, notes, and settings stay in your browser's local storage. Only when you press{' '}
            <strong>Refactor with AI</strong> is that snippet sent over HTTPS to CodeNote's serverless proxy, which forwards it to the
            configured OpenAI-compatible provider for processing. The proxy does not store your code, and no AI provider key is ever saved on your device.
          </span>
        </div>
      </section>

      {/* ── Pomodoro ── */}
      <section className="card settings-section">
        <h2>Pomodoro Focus</h2>
        <p className="section-sub">Structure deep-focus work: a countdown lives in the topbar and chimes when a phase ends.</p>

        <div className="pomo-settings-grid">
          <div className="field">
            <label htmlFor="pomo-focus">Focus (min)</label>
            <input
              id="pomo-focus"
              className="input"
              type="number"
              min={1}
              max={180}
              value={pm.focusMin}
              onChange={e => updatePomodoro({ focusMin: clamp(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="pomo-short">Short break (min)</label>
            <input
              id="pomo-short"
              className="input"
              type="number"
              min={1}
              max={60}
              value={pm.shortMin}
              onChange={e => updatePomodoro({ shortMin: clamp(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="pomo-long">Long break (min)</label>
            <input
              id="pomo-long"
              className="input"
              type="number"
              min={1}
              max={120}
              value={pm.longMin}
              onChange={e => updatePomodoro({ longMin: clamp(e.target.value) })}
            />
          </div>
          <div className="field">
            <label htmlFor="pomo-cycle">Focus sessions per cycle</label>
            <input
              id="pomo-cycle"
              className="input"
              type="number"
              min={1}
              max={12}
              value={pm.sessionsBeforeLong}
              onChange={e => updatePomodoro({ sessionsBeforeLong: clamp(e.target.value) })}
            />
          </div>
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={pm.autoStartNext}
            onChange={e => updatePomodoro({ autoStartNext: e.target.checked })}
          />
          Automatically start the next phase when a timer completes
        </label>
        <span className="hint">Tip: press <kbd>Ctrl/⌘</kbd>+<kbd>P</kbd> in the topbar to open the timer controls.</span>
      </section>

      {/* ── Trash (deleted snippets) ── */}
      <section className="card settings-section">
        <h2>Trash</h2>
        <p className="section-sub">
          Deleted snippets are kept here so you can recover them. Set a retention window below to automatically
          empty the trash, or restore individual snippets at any time.
        </p>

        <div className="pomo-settings-grid">
          <div className="field">
            <label htmlFor="trash-retention">Keep deleted snippets (days)</label>
            <input
              id="trash-retention"
              className="input"
              type="number"
              min={1}
              max={365}
              value={settings.trashRetentionDays}
              onChange={e => setTrashRetention(e.target.value)}
            />
            <span className="hint">Snippets in the trash older than this are permanently deleted.</span>
          </div>
        </div>

        <div className="history-toolbar">
          <span className="history-count">{trashItems.length} item{trashItems.length === 1 ? '' : 's'} in trash</span>
          <div className="history-toolbar-actions">
            {trashItems.length > 0 && (
              <button className="btn btn-danger btn-xs" onClick={emptyTrashNow}>
                <IconTrash size={13} /> Empty trash
              </button>
            )}
            <button
              className={`btn btn-secondary btn-xs ${selecting ? 'active' : ''}`}
              onClick={() => { setSelecting(v => !v); setSelected(new Set()) }}
            >
              {selecting ? 'Done' : 'Select'}
            </button>
          </div>
        </div>

        {trashItems.length === 0 ? (
          <div className="history-empty">
            Nothing in the trash. Delete a snippet from the library and it will appear here so you can recover it.
          </div>
        ) : (
          <>
            <div className="history-list">
              {trashItems.map(s => (
                <div className="history-row" key={s.id}>
                  {selecting && (
                    <input
                      type="checkbox"
                      aria-label="Select snippet"
                      checked={selected.has(s.id)}
                      onChange={() => toggleSelected(s.id)}
                    />
                  )}
                  <span className="history-dot warn" aria-hidden />
                  <div className="history-meta">
                    <strong>{s.title || 'Untitled snippet'}</strong>
                    <span>
                      <IconTimer size={11} /> deleted {s.deletedAt ? timeAgo(s.deletedAt) : ''}
                    </span>
                  </div>
                  <div className="history-actions">
                    <button className="btn btn-secondary btn-xs" onClick={() => restoreMany([s.id])}>
                      <IconRotateCcw size={13} /> Restore
                    </button>
                    <button className="btn btn-danger btn-xs" onClick={() => purgeMany([s.id])}>
                      <IconTrash size={13} /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {selecting && (
              <div className="history-bulk">
                <span className="bulk-n">{selected.size} of {trashItems.length} selected</span>
                <label className="bulk-select-all">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                  Select all
                </label>
                <div className="history-bulk-actions">
                  <button className="btn btn-secondary btn-xs" disabled={!selected.size} onClick={() => restoreMany([...selected])}>
                    <IconRotateCcw size={13} /> Restore
                  </button>
                  <button className="btn btn-danger btn-xs" disabled={!selected.size} onClick={() => purgeMany([...selected])}>
                    <IconTrash size={13} /> Delete forever
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* ── Data & backup ── */}
      <section className="card settings-section">
        <h2>Data & Backup</h2>
        <p className="section-sub">Everything lives in your browser's local storage. Export regularly as a safety net.</p>

        <div className="stats-grid">
          <div className="stat-box"><div className="stat-num">{stats.snippetCount}</div><div className="stat-label">Snippets</div></div>
          <div className="stat-box"><div className="stat-num">{stats.versionCount}</div><div className="stat-label">Versions</div></div>
          <div className="stat-box"><div className="stat-num">{(stats.bytes / 1024).toFixed(1)} KB</div><div className="stat-label">Stored</div></div>
        </div>

        <div className="ai-actions">
          <button className="btn btn-secondary" onClick={onExport}><IconDownload size={15} /> Export backup</button>
          <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}><IconUpload size={15} /> Import backup</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0]
              if (f) onImportFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </section>

      {/* ── Danger zone ── */}
      <section className="card settings-section danger-zone">
        <h2>Danger Zone</h2>
        <p className="section-sub">Irreversible actions. Consider exporting a backup first.</p>
        <div className="ai-actions">
          <button className="btn btn-danger" onClick={onWipe}><IconX size={15} /> Erase all data</button>
        </div>
      </section>

      <p className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 24 }}>
        CodeNote · 100% local-first · <IconSun size={12} /> / <IconMoon size={12} /> themes persist automatically
      </p>
    </div>
  )
})