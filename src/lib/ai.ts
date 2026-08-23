import type { Settings } from '../types'

export interface AiResult {
  ok: boolean
  code?: string
  explanation?: string
  error?: string
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const SYSTEM_PROMPT = `You are an expert software engineer and code reviewer.
The user provides a code snippet. Refactor it to be cleaner, more idiomatic, and better optimized while preserving its exact behavior and public interface.
Rules:
- Return ONLY this exact format:
<CODE>
...the complete refactored code...
</CODE>
<NOTES>
A brief bullet list of the improvements made.
</NOTES>
- Keep the same programming language unless explicitly asked otherwise.
- Do not add placeholder comments like "// rest unchanged". Return the full runnable code.`

const TIMEOUT_MS = 60_000

async function chat(settings: Settings['ai'], messages: ChatMessage[], signal?: AbortSignal): Promise<string> {
  if (!settings.apiKey.trim()) throw new Error('No API key configured. Add your OpenAI-compatible key in Settings.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true })

  try {
    const res = await fetch(`${settings.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.2,
        messages,
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new Error('Invalid or unauthorized API key (HTTP 401). Check your key in Settings.')
      if (res.status === 429) throw new Error('Rate limited by the provider (HTTP 429). Wait a moment and retry.')
      let detail = ''
      try {
        const j = await res.json()
        detail = j?.error?.message ? ` — ${j.error.message}` : ''
      } catch { /* ignore body parse errors */ }
      throw new Error(`Provider error HTTP ${res.status}${detail}`)
    }

    const data = await res.json()
    const content: string | undefined = data?.choices?.[0]?.message?.content
    if (!content) throw new Error('Empty response from model.')
    return content
  } catch (err: unknown) {
    if ((err as DOMException)?.name === 'AbortError') throw new Error('Request timed out.')
    if (err instanceof TypeError) {
      throw new Error('Network request failed. Check your connection, the Base URL, and that the endpoint allows browser (CORS) requests.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function refactorCode(
  code: string,
  language: string,
  settings: Settings['ai'],
  signal?: AbortSignal,
): Promise<AiResult> {
  try {
    const content = await chat(settings, [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Language: ${language}\n\nRefactor this code:\n\n${code}` },
    ], signal)

    const codeMatch = content.match(/<CODE>([\s\S]*?)<\/CODE>/i)
    const notesMatch = content.match(/<NOTES>([\s\S]*?)<\/NOTES>/i)

    if (!codeMatch) {
      // Model ignored the format — use whole response as code
      return { ok: true, code: content.trim(), explanation: '' }
    }
    return {
      ok: true,
      code: codeMatch[1].trim().replace(/^```[\w-]*\n?/, '').replace(/\n```$/, ''),
      explanation: notesMatch ? notesMatch[1].trim() : '',
    }
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}