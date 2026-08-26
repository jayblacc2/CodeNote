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

// Vue SFC grammar — prismjs 1.29 ships no standalone prism-vue component, so
// register one here: reuse the markup grammar for the template shell and embed
// CSS / JavaScript inside <style> / <script> blocks.
if (!Prism.languages.vue) {
  Prism.languages.vue = Prism.languages.extend('markup', {})
  Prism.languages.insertBefore('vue', 'tag', {
    style: {
      pattern: /<style[\s\S]*?<\/style>/i,
      greedy: true,
      inside: {
        'language-css': { pattern: /[\s\S]+/, inside: Prism.languages.css },
      },
    },
    script: {
      pattern: /<script[\s\S]*?<\/script>/i,
      greedy: true,
      inside: {
        'language-javascript': { pattern: /[\s\S]+/, inside: Prism.languages.javascript },
      },
    },
  })
}

export function highlight(code: string, lang: string): string {
  const normalized = normalizeLang(lang)
  const grammar = Prism.languages[normalized] ?? Prism.languages.plaintext
  try {
    return Prism.highlight(code, grammar, normalized)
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
