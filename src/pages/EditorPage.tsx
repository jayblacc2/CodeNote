import { memo, useCallback, useEffect, useRef, useState } from 'react'
import type { Snippet, SnippetVersion } from '../types'
import { detectLanguage } from '../lib/detect'
import { refactorCode } from '../lib/ai'
import type { AiResult } from '../lib/ai'
import { normalizeLang } from '../lib/highlight'
import { renderMarkdown } from '../lib/markdown'
import { langLabel, LANGUAGES } from '../lib/languages'
import { timeAgo } from '../lib/utils'
import { getHistory, pushHistory, restoreHistory } from '../lib/versionStore'
import { shareSnippet } from '../lib/share'
import { copyToClipboard } from '../lib/clipboard'
import { CodeBlock } from '../components/CodeBlock'
import { TagInput } from '../components/TagInput'
import { useToast } from '../components/toast'
import {
  IconArrowLeft, IconStar, IconShare, IconSparkles, IconHistory,
  IconTrash, IconCopy, IconCheck,
} from '../components/icons'
import type { StoreApi } from '../hooks/useStore'

interface Props {
  id: string
  store: StoreApi
  onBack: () => void
}

type NotesMode = 'edit' | 'preview'
type AiState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; code: string; explanation: string; remainingToday?: number; error?: never }
  | { status: 'error'; error: string; reason?: AiResult['reason'] }

export const EditorPage = memo(function EditorPage({ id, store, onBack }: Props) {
  const snippet = store.snippets[id]
  const toast = useToast()
  const [notesMode, setNotesMode] = useState<NotesMode>('edit')
  const [showHistory, setShowHistory] = useState(false)
  const [ai, setAi] = useState<AiState>({ status: 'idle' })
  const [showCodePreview, setShowCodePreview] = useState(false)
  const [savedFlash, setSavedFlash] = useState<'shown' | 'leaving' | null>(null)

  // ── version-history bookkeeping ───────────────────────────────────
  const dirtyRef = useRef(false)
  const mountedRef = useRef(true)

  const snapOf = (s: Snippet) => ({ code: s.code, title: s.title, notes: s.notes, tags: s.tags })

  const commitHistory = useCallback(() => {
    if (!dirtyRef.current || !snippet || !snippet.id) return
    const snap = snapOf(snippet)
    const last = getHistory(snippet.id)[0]
    if (
      last &&
      last.code === snap.code &&
      last.title === snap.title &&
      last.notes === snap.notes &&
      JSON.stringify(last.tags) === JSON.stringify(snap.tags)
    ) {
      dirtyRef.current = false
      return
    }
    // Skip history for an empty brand-new snippet
    if (!snap.code.trim() && !snap.title.trim() && !snap.notes.trim()) {
      dirtyRef.current = false
      return
    }
    pushHistory(snippet.id, snap, 'manual-edit')
    dirtyRef.current = false
  }, [snippet])

  useEffect(() => {
    if (!snippet) return
    const t = setTimeout(() => commitHistory(), 2500)
    return () => clearTimeout(t)
  }, [snippet, commitHistory])

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // "Saved" trust cue: flash briefly whenever the snippet is persisted
  const firstSaveRef = useRef(true)
  useEffect(() => {
    if (!snippet) return
    if (firstSaveRef.current) { firstSaveRef.current = false; return }
    setSavedFlash('shown')
    const t1 = setTimeout(() => setSavedFlash('leaving'), 1400)
    const t2 = setTimeout(() => setSavedFlash(null), 1800)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [snippet?.updatedAt])

  if (!snippet) {
    return (
      <div className="page">
        <h1 className="sr-only">Editor</h1>
        <div className="empty-state">
          <h3>Snippet not found</h3>
          <button className="btn btn-secondary" onClick={onBack}><IconArrowLeft size={15} /> Back to library</button>
        </div>
      </div>
    )
  }

  // ── field mutations (auto-stamp updatedAt, re-run detection) ─────
  const mutate = (patch: Partial<Snippet>) => {
    dirtyRef.current = true
    store.updateSnippet({ ...snippet, ...patch, updatedAt: new Date().toISOString() })
  }

  const onCodeChange = (code: string) => {
    let language = snippet.language
    if (!snippet.languageConfirmed) {
      const det = detectLanguage(code)
      if (det !== 'plaintext') language = det
    }
    mutate({ code, language })
  }

  const onLanguageSelect = (value: string) => {
    mutate({ language: value, languageConfirmed: true })
  }

  const commitNow = () => commitHistory()

  // ── AI refactor ──────────────────────────────────────────────────
  const runRefactor = async () => {
    if (!snippet.code.trim()) { toast('Add some code first', 'error'); return }
    setAi({ status: 'loading' })
    const res = await refactorCode(snippet.code, snippet.language)
    if (!mountedRef.current) return
    if (res.ok && res.code) {
      setAi({ status: 'done', code: res.code, explanation: res.explanation ?? '', remainingToday: res.remainingToday })
    } else {
      setAi({ status: 'error', error: res.error ?? 'Unknown error', reason: res.reason })
    }
  }

  const acceptRefactor = () => {
    if (ai.status !== 'done') return
    const updated: Snippet = { ...snippet, code: ai.code, updatedAt: new Date().toISOString() }
    pushHistory(snippet.id, snapOf(updated), 'ai-refactor')
    dirtyRef.current = false
    store.updateSnippet(updated)
    setAi({ status: 'idle' })
    toast('Refactored code applied', 'success')
  }

  const onShare = async () => {
    const r = await shareSnippet(snippet)
    if (r.message) toast(r.message, r.ok ? 'success' : 'error')
  }

  const onCopy = async () => {
    const ok = await copyToClipboard(snippet.code)
    toast(ok ? 'Code copied to clipboard' : 'Copy failed', ok ? 'success' : 'error')
  }

  const onRevert = (v: SnippetVersion) => {
    // snapshot current state first so revert is itself reversible
    pushHistory(snippet.id, snapOf(snippet), 'revert')
    dirtyRef.current = false
    mutate({ code: v.code, title: v.title, notes: v.notes, tags: v.tags })
    setShowHistory(false)
    toast('Reverted to previous version', 'success')
  }

  const notesHtml = renderMarkdown(snippet.notes)
  const history = getHistory(snippet.id)

  return (
    <div className="page">
      <h1 className="sr-only">Editor</h1>
      {/* ── Topbar ── */}
      <div className="editor-topbar">
        <button className="btn btn-ghost editor-back" onClick={onBack}>
          <IconArrowLeft size={16} /> Library
        </button>
        <span className="lang-badge">{langLabel(snippet.language)}</span>
        <span className="spacer" />
        <button className="btn btn-secondary" onClick={onCopy}><IconCopy size={15} /> Copy</button>
        <button className="btn btn-secondary" onClick={onShare}><IconShare size={15} /> Share</button>
        <button className={`btn btn-primary ${ai.status === 'loading' ? 'shimmering' : ''}`} onClick={runRefactor} disabled={ai.status === 'loading'}>
          {ai.status === 'loading' ? <span className="ai-spinner" /> : <IconSparkles size={15} />}
          {ai.status === 'loading' ? 'Refactoring…' : 'Refactor with AI'}
        </button>
      </div>

      {/* ── Title & meta ── */}
      <input
        className="title-input"
        value={snippet.title}
        placeholder="Untitled snippet"
        onChange={e => mutate({ title: e.target.value })}
        onBlur={commitNow}
        aria-label="Snippet title"
      />
      <div className="editor-meta-row">
        {savedFlash && (
          <span className={`saved-pill ${savedFlash === 'leaving' ? 'leaving' : ''}`}>
            <IconCheck size={11} /> Saved
          </span>
        )}
        <span>Created {timeAgo(snippet.createdAt)}</span>
        <span className="dot">·</span>
        <span>Edited {timeAgo(snippet.updatedAt)}</span>
        <button
          className={`fav-btn ${snippet.favorite ? 'on' : ''}`}
          onClick={() => store.toggleFavorite(snippet.id)}
          title={snippet.favorite ? 'Unpin' : 'Pin to top'}
          aria-label={snippet.favorite ? 'Unpin' : 'Pin'}
        >
          <IconStar size={16} filled={snippet.favorite} />
        </button>
        <button className="icon-btn" onClick={() => setShowHistory(true)} title="Version history" aria-label="Version history">
          <IconHistory size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            if (!snippet) return
            // Capture the version list first so Undo can restore it too
            const history = getHistory(snippet.id)
            store.deleteSnippet(snippet.id)
            toast('Snippet deleted', 'info', {
              label: 'Undo',
              run: () => {
                store.restoreSnippet(snippet)
                restoreHistory(snippet.id, history)
              },
            }, 6000)
            onBack()
          }}
          title="Delete snippet"
          aria-label="Delete snippet"
        >
          <IconTrash size={16} />
        </button>
      </div>

      {/* ── AI result panel ── */}
      {ai.status === 'loading' && (
        <div className="ai-panel">
          <div className="ai-panel-head"><span className="ai-spinner" /> Refactoring with AI…</div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Sent via CodeNote's secure proxy to your AI provider. No API key is stored on this device.</p>
        </div>
      )}
      {ai.status === 'error' && (
        <div className="ai-panel">
          <div className="ai-panel-head"><IconSparkles size={15} /> AI refactor failed</div>
          <div className="ai-error">{ai.error}</div>
          <div className="ai-actions">
            {ai.reason === 'auth' && (
              <button className="btn btn-secondary" onClick={() => { window.location.hash = '#/settings' }}>Sign in in Settings</button>
            )}
            <button className="btn btn-ghost" onClick={() => setAi({ status: 'idle' })}>Dismiss</button>
          </div>
        </div>
      )}
      {ai.status === 'done' && (
        <div className="ai-panel">
          <div className="ai-panel-head"><IconSparkles size={15} /> Suggested refactor</div>
          <div className="ai-diff">
            <div className="ai-diff-col">
              <div className="ai-diff-label">Original ({snippet.code.split('\n').length} lines)</div>
              <CodeBlock code={snippet.code} language={snippet.language} maxHeight={380} />
            </div>
            <div className="ai-diff-col">
              <div className="ai-diff-label">Refactored ({ai.code.split('\n').length} lines)</div>
              <CodeBlock code={ai.code} language={snippet.language} maxHeight={380} />
            </div>
          </div>
          {ai.explanation && <div className="ai-explanation">{ai.explanation}</div>}
          <div className="ai-actions">
            <button className="btn btn-primary" onClick={acceptRefactor}><IconCheck size={15} /> Apply refactor</button>
            <button className="btn btn-secondary" onClick={() => setAi({ status: 'idle' })}>Discard</button>
            {ai.remainingToday !== undefined && (
              <span className="muted caption" style={{ alignSelf: 'center' }}>{ai.remainingToday} AI refactors left today</span>
            )}
          </div>
        </div>
      )}

      {/* ── Code editor ── */}
      <div className="code-section">
        <div className="code-section-head">
          <span className="panel-title">Code</span>
          <select
            className="select-mini lang-mini"
            value={snippet.language}
            onChange={e => onLanguageSelect(e.target.value)}
            aria-label="Syntax highlighting language"
            title="Language used for syntax highlighting"
          >
            {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          {snippet.languageConfirmed ? (
            <span className="lang-chip manual" title="You chose this language — it stays fixed unless changed">manual</span>
          ) : (
            <span className="lang-chip auto" title="Guessed automatically from the code — pick a language above to set it manually">auto-detect</span>
          )}
          <span className="notes-tabs">
            <button className={`notes-tab ${!showCodePreview ? 'active' : ''}`} onClick={() => setShowCodePreview(false)}>Edit</button>
            <button className={`notes-tab ${showCodePreview ? 'active' : ''}`} onClick={() => setShowCodePreview(true)}>Preview</button>
          </span>
          <span className="spacer" />
          <span className="muted caption">{snippet.code.split('\n').length} lines</span>
        </div>
        {showCodePreview ? (
          <CodeBlock code={snippet.code} language={normalizeLang(snippet.language)} maxHeight={520} />
        ) : (
          <textarea
            className="code-textarea"
            value={snippet.code}
            onChange={e => onCodeChange(e.target.value)}
            onBlur={commitNow}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            placeholder={'Paste your code here — formatting and syntax highlighting are applied automatically…'}
            aria-label="Code editor"
          />
        )}
      </div>

      {/* ── Notes ── */}
      <div className="notes-section">
        <div className="code-section-head">
          <span className="panel-title">Notes <span className="muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>— Markdown supported</span></span>
          <span className="notes-tabs">
            <button className={`notes-tab ${notesMode === 'edit' ? 'active' : ''}`} onClick={() => setNotesMode('edit')}>Edit</button>
            <button className={`notes-tab ${notesMode === 'preview' ? 'active' : ''}`} onClick={() => setNotesMode('preview')}>Preview</button>
          </span>
        </div>
        {notesMode === 'edit' ? (
          <textarea
            className="notes-textarea"
            value={snippet.notes}
            onChange={e => mutate({ notes: e.target.value })}
            onBlur={commitNow}
            placeholder={'Add learning notes, explanations, links…\n\nSupports **bold**, `code`, - lists, # headings'}
            aria-label="Notes"
          />
        ) : (
          <div className="card" style={{ padding: '14px 18px' }}>
            <div className="markdown-body" dangerouslySetInnerHTML={{ __html: notesHtml }} />
          </div>
        )}
      </div>

      {/* ── Tags ── */}
      <div className="code-section">
        <span className="panel-title">Tags</span>
        <TagInput tags={snippet.tags} onChange={(tags: string[]) => { dirtyRef.current = true; mutate({ tags }); commitNow() }} />
      </div>

      {/* ── Version history modal ── */}
      {showHistory && (
        <div className="modal-backdrop" onClick={() => setShowHistory(false)}>
          <div className="modal-card card" onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 4px', fontSize: 17 }}>Version history</h2>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: 13 }}>Every edit is snapshotted automatically. Reverting preserves your current state.</p>
            {history.length === 0 ? (
              <p className="muted" style={{ fontSize: 13.5 }}>No versions yet — edits are tracked as you type.</p>
            ) : (
              <div className="history-list">
                {history.map((v, i) => (
                  <div key={v.versionId} className={`history-item ${i === 0 ? 'current' : ''}`}>
                    <div className="history-info">
                      <div className="history-when">{timeAgo(v.savedAt)}</div>
                      <span className={`trigger-pill ${v.trigger}`}>{v.trigger.replace('-', ' ')}</span>
                    </div>
                    <details>
                      <summary className="btn btn-ghost">Preview</summary>
                      <CodeBlock code={v.code.slice(0, 600)} language={snippet.language} maxHeight={280} />
                    </details>
                    <button className="btn btn-secondary" disabled={i === 0} onClick={() => onRevert(v)} title="Restore this version">
                      Revert
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowHistory(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
})