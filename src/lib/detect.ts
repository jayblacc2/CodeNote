// Heuristic programming-language detection for pasted code.
// Ordered rules; first strong match wins.

interface Rule {
  lang: string
  test: RegExp
}

const RULES: Rule[] = [
  // Vue SFC
  { lang: 'vue', test: /<template[\s>][\s\S]*<\/template>|<script\s+setup|<style\s+scoped/i },
  // Python
  { lang: 'python', test: /^\s*def\s+\w+\s*\(|^\s*class\s+\w+.*:\s*$|^\s*from\s+[\w.]+\s+import|^\s*import\s+\w+\s*$|^if\s+__name__\s*==/m },
  // JSX/TSX — React components
  { lang: 'jsx', test: /from\s+['"]react['"]|useState|useEffect|useRef|useMemo|useCallback|ReactDOM|createRoot/i },
  { lang: 'jsx', test: /return\s*\(?\s*<[A-Z][\w.]*[\s/>]/ },
  { lang: 'jsx', test: /^\s*(export\s+)?(default\s+)?function\s+[A-Z]\w*\s*\(/m },
  // Next.js markers
  { lang: 'jsx', test: /next\/head|next\/link|next\/image|getServerSideProps|getStaticProps|'use client'/ },
  // Vue script imports
  { lang: 'javascript', test: /from\s+['"]vue['"]/i },
  // TypeScript signals
  { lang: 'typescript', test: /:\s*(string|number|boolean|void|any)\b|interface\s+\w+\s*\{|type\s+\w+\s*=|<T\s+extends|as\s+(const|string|number)/ },
  // Shell
  { lang: 'bash', test: /^#!\s*\/bin\/(ba)?sh|^\s*(npm|yarn|pnpm|git|cd|sudo|apt|brew)\s+/m },
  // SQL
  { lang: 'sql', test: /\b(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE)\b/i },
  // CSS
  { lang: 'css', test: /^[.#@:\w-]+\s*\{[^}]*:[^}]*\}/m },
  // HTML
  { lang: 'markup', test: /^\s*<!DOCTYPE html|<html[\s>]/i },
  // JSON
  { lang: 'json', test: /^\s*[[{][\s\S]*[\]}]\s*$/ },
]

export function detectLanguage(code: string): string {
  const trimmed = code.trim()
  if (!trimmed) return 'plaintext'

  for (const rule of RULES) {
    if (rule.test.test(trimmed)) {
      if (rule.lang === 'javascript') return 'javascript'
      return rule.lang
    }
  }

  // Generic JS fallback: common tokens
  if (/\b(const|let|var|function|=>|console\.log|document\.|window\.|require\()\b/.test(trimmed)) {
    return 'javascript'
  }
  if (/^\s*[{}[\]]/.test(trimmed) && /["':]/.test(trimmed)) return 'json'

  return 'plaintext'
}
