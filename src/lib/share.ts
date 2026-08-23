import type { Snippet } from '../types'

export interface ShareResult {
  ok: boolean
  method: 'native' | 'clipboard-fallback' | 'failed'
  message: string
}

/** Format a snippet as a chat-friendly message with a fenced, language-tagged code block. */
export function formatSnippetForShare(s: Snippet): string {
  const parts: string[] = []
  if (s.title.trim()) {
    parts.push(`📌 ${s.title.trim()}`)
  }
  const tags = s.tags.length ? `\n🏷️ ${s.tags.map(t => `#${t}`).join(' ')}` : ''
  parts.push(`\`\`\`${s.language}\n${s.code}\n\`\`\``)
  if (s.notes.trim()) {
    parts.push(`\n📝 ${s.notes.trim()}`)
  }
  if (tags) parts.push(tags)
  return parts.join('\n')
}

/**
 * Share via Web Share API (opens the OS share sheet on mobile → WhatsApp,
 * Telegram, Slack, SMS, email…). Falls back to clipboard on unsupported browsers.
 */
export async function shareSnippet(s: Snippet): Promise<ShareResult> {
  const text = formatSnippetForShare(s)
  const title = s.title || 'Code snippet'

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text })
      return { ok: true, method: 'native', message: 'Shared successfully' }
    } catch (err) {
      // User cancelled the share sheet — not an error worth surfacing
      if ((err as DOMException)?.name === 'AbortError') {
        return { ok: true, method: 'native', message: '' }
      }
      // Fall through to clipboard fallback
    }
  }

  try {
    await navigator.clipboard.writeText(text)
    return { ok: true, method: 'clipboard-fallback', message: 'Sharing not supported here — copied to clipboard instead' }
  } catch {
    return { ok: false, method: 'failed', message: 'Unable to share or copy' }
  }
}
