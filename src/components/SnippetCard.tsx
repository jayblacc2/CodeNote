import { memo, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Snippet } from '../types'
import { highlight, normalizeLang } from '../lib/highlight'
import { copyToClipboard } from '../lib/clipboard'
import { shareSnippet } from '../lib/share'
import { timeAgo } from '../lib/utils'
import { getHistory, restoreHistory } from '../lib/versionStore'
import { useToast } from './toast'
import { IconCopy, IconCheck, IconShare, IconStar, IconTrash } from './icons'

interface Props {
  snippet: Snippet
  onOpen: (id: string) => void
  onToggleFavorite: (id: string) => void
  onDelete: (id: string) => void
  onRestore: (s: Snippet) => void
  style?: CSSProperties
}

export const SnippetCard = memo(function SnippetCard({ snippet: s, onOpen, onToggleFavorite, onDelete, onRestore, style }: Props) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)

  const previewLines = useMemo(() => s.code.split('\n').slice(0, 12).join('\n'), [s.code])
  const previewHtml = useMemo(() => {
    try {
      return highlight(previewLines, s.language)
    } catch {
      return previewLines.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    }
  }, [previewLines, s.language])
  const lang = normalizeLang(s.language)

  const onDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    // Capture the version list first so Undo can restore it too
    const history = getHistory(s.id)
    onDelete(s.id)
    toast('Snippet deleted', 'info', {
      label: 'Undo',
      run: () => {
        onRestore(s)
        restoreHistory(s.id, history)
      },
    }, 6000)
  }

  const onCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (await copyToClipboard(s.code)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
      toast('Code copied', 'success')
    }
  }

  const onShare = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const r = await shareSnippet(s)
    if (r.message) toast(r.message, r.ok ? 'success' : 'error')
  }

  return (
    <article
      className="card snippet-card"
      style={style}
      role="button"
      tabIndex={0}
      aria-label={`Open snippet: ${s.title || 'Untitled snippet'}`}
      onClick={() => onOpen(s.id)}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(s.id)
        }
      }}
    >
      <div className="snippet-card-head">
        <h3 className={`snippet-card-title ${s.title ? '' : 'untitled'}`}>{s.title || 'Untitled snippet'}</h3>
        <button
          className={`fav-btn ${s.favorite ? 'on' : ''}`}
          onClick={e => { e.stopPropagation(); onToggleFavorite(s.id) }}
          aria-label={s.favorite ? 'Unfavorite' : 'Favorite'}
          title={s.favorite ? 'Unpin' : 'Pin to top'}
        >
          <IconStar size={15} filled={s.favorite} />
        </button>
      </div>

      <div className="snippet-card-meta">
        <span className="lang-badge">{lang}</span>
        <span className="snippet-time">edited {timeAgo(s.updatedAt)}</span>
      </div>

      <pre className="snippet-preview">
        <code dangerouslySetInnerHTML={{ __html: previewHtml }} />
      </pre>

      <div className="snippet-card-foot">
        <div className="snippet-tags">
          {s.tags.slice(0, 3).map(t => <span key={t} className="tag-chip">#{t}</span>)}
          {s.tags.length > 3 && <span className="tag-chip">+{s.tags.length - 3}</span>}
        </div>
        <div className="snippet-actions" onClick={e => e.stopPropagation()}>
          <button className={`mini-btn ${copied ? 'copied' : ''}`} onClick={onCopy} title="Copy code" aria-label="Copy code">
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          </button>
          <button className="mini-btn" onClick={onShare} title="Share to chat apps" aria-label="Share">
            <IconShare size={14} />
          </button>
          <button className="mini-btn" onClick={onDeleteClick} title="Delete" aria-label="Delete">
            <IconTrash size={14} />
          </button>
        </div>
      </div>
    </article>
  )
})
