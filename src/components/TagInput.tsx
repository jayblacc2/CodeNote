import { useState } from 'react'
import type { KeyboardEvent } from 'react'

interface Props {
  tags: string[]
  onChange: (tags: string[]) => void
}

/** Inline tag editor — Enter/comma adds a chip, × removes it. */
export function TagInput({ tags, onChange }: Props) {
  const [draft, setDraft] = useState('')

  const addTag = () => {
    const t = draft.trim().replace(/^#/, '').toLowerCase()
    if (t && !tags.includes(t)) onChange([...tags, t])
    setDraft('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag()
    } else if (e.key === 'Backspace' && !draft && tags.length) {
      onChange(tags.slice(0, -1))
    }
  }

  return (
    <div className="tag-editor">
      {tags.map(tag => (
        <span key={tag} className="tag-chip">
          #{tag}
          <button onClick={() => onChange(tags.filter(t => t !== tag))} aria-label={`Remove tag ${tag}`}>
            ×
          </button>
        </span>
      ))}
      <input
        className="tag-input"
        value={draft}
        placeholder="+ tag"
        onChange={e => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={addTag}
        aria-label="Add a tag"
      />
    </div>
  )
}