// Language options shown in the editor selector (label ↔ stored value).

export interface LangOption {
  value: string
  label: string
}

export const LANGUAGES: LangOption[] = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'jsx', label: 'React / JSX' },
  { value: 'nextjs', label: 'Next.js' },
  { value: 'vue', label: 'Vue' },
  { value: 'python', label: 'Python' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'tsx', label: 'React TSX' },
  { value: 'markup', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Shell' },
  { value: 'sql', label: 'SQL' },
  { value: 'plaintext', label: 'Plain text' },
]

export function langLabel(value: string): string {
  return LANGUAGES.find(l => l.value === value)?.label ?? value
}