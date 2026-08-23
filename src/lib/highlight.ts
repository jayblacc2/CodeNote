// Centralized Prism setup: core + language grammars + custom theme registration.

import Prism from 'prismjs'
import 'prismjs/components/prism-markup'
import 'prismjs/components/prism-clike'
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-tsx'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-css'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-sql'

export function highlight(code: string, lang: string): string {
  const grammar = Prism.languages[lang] ?? Prism.languages.plaintext
  try {
    return Prism.highlight(code, grammar, lang)
  } catch {
    return escapeHtml(code)
  }
}

export function normalizeLang(lang: string): string {
  switch (lang) {
    case 'react': return 'jsx'
    case 'nextjs': return 'jsx'
    case 'vue': return 'vue'
    case 'html': return 'markup'
    case 'sh': case 'shell': return 'bash'
    default: return lang
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
