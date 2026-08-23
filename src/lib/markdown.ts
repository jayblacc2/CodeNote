import { marked } from 'marked'
import DOMPurify from 'dompurify'

marked.setOptions({
  gfm: true,
  breaks: true,
})

/** Render Markdown to sanitized HTML (XSS-safe via DOMPurify). */
export function renderMarkdown(md: string): string {
  if (!md.trim()) return ''
  const raw = marked.parse(md, { async: false }) as string
  return DOMPurify.sanitize(raw)
}
