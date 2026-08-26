import { useMemo, useState } from 'react'
import { highlight, normalizeLang } from '../lib/highlight'
import { copyToClipboard } from '../lib/clipboard'
import { useToast } from './toast'
import { IconCopy, IconCheck } from './icons'

interface Props {
  code: string
  language: string
  maxHeight?: number
  showLineNumbers?: boolean
}

/** Read-only syntax-highlighted code block with a copy button. */
export function CodeBlock({ code, language, maxHeight = 560, showLineNumbers = false }: Props) {
  const toast = useToast()
  const [copied, setCopied] = useState(false)

  const html = useMemo(() => highlight(code, language), [code, language])
  const lines = useMemo(() => code.split('\n').length, [code])
  const cssLang = useMemo(() => normalizeLang(language), [language])

  const onCopy = async () => {
    if (await copyToClipboard(code)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
      toast('Copied to clipboard', 'success')
    } else {
      toast('Copy failed', 'error')
    }
  }

  return (
    <div className="code-highlighted" style={{ position: 'relative' }}>
      <button
        className={`mini-btn ${copied ? 'copied' : ''}`}
        onClick={onCopy}
        style={{ position: 'absolute', top: 8, right: 8, zIndex: 2, background: 'var(--bg-card)', border: '1px solid var(--border)' }}
        aria-label="Copy code"
        title="Copy code"
      >
        {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
      </button>
      <pre style={{ maxHeight }} className={showLineNumbers ? 'line-numbers' : undefined}>
        <code
          className={`language-${cssLang}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {showLineNumbers && (
          <span className="line-numbers-rows" aria-hidden="true">
            {Array.from({ length: lines }, (_, i) => <span key={i} />)}
          </span>
        )}
      </pre>
    </div>
  )
}
