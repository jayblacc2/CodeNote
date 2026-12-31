import { getAccessToken } from './supabase'

export interface AiResult {
  ok: boolean
  code?: string
  explanation?: string
  remainingToday?: number
  dailyLimit?: number
  reason?: 'auth' | 'quota' | 'config' | 'validation' | 'upstream'
  error?: string
}

export interface AiQuota {
  ok: boolean
  dailyLimit?: number
  usedToday?: number
  remainingToday?: number
  reason?: AiResult['reason']
  error?: string
}

const TIMEOUT_MS = 60_000

async function postRefactor(code: string, language: string, signal?: AbortSignal) {
  const token = await getAccessToken()
  if (!token) {
    return {
      status: 401,
      body: { ok: false, reason: 'auth', error: 'Sign in with your CodeNote account to use AI refactoring (no API key needed).' },
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true })

  try {
    const res = await fetch('/api/refactor', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ code, language }),
      signal: controller.signal,
    })
    const body = await res.json().catch(() => ({}))
    return { status: res.status, body }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchAiQuota(signal?: AbortSignal): Promise<AiQuota> {
  try {
    const token = await getAccessToken()
    if (!token) return { ok: false, reason: 'auth', error: 'Sign in to check your daily AI quota.' }
    const res = await fetch('/api/refactor', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok || !body.ok) {
      return { ok: false, reason: body.reason ?? 'upstream', error: body.error ?? `Status check failed (HTTP ${res.status}).` }
    }
    return body as AiQuota
  } catch (err: unknown) {
    if ((err as DOMException)?.name === 'AbortError') return { ok: false, reason: 'upstream', error: 'Status check timed out.' }
    return { ok: false, reason: 'upstream', error: 'Could not reach the CodeNote AI proxy. Check your connection.' }
  }
}

export async function refactorCode(code: string, language: string, signal?: AbortSignal): Promise<AiResult> {
  try {
    const { status, body } = await postRefactor(code, language, signal)
    if (status === 401 || status === 403) {
      return {
        ok: false,
        reason: 'auth',
        error: body.error || 'Please sign in again to use AI refactoring.',
      }
    }
    if (!body.ok) {
      return {
        ok: false,
        reason: body.reason ?? 'upstream',
        error: body.error || `AI refactor failed (HTTP ${status}).`,
        dailyLimit: body.dailyLimit,
        remainingToday: body.remainingToday,
      }
    }
    return {
      ok: true,
      code: body.code,
      explanation: body.explanation ?? '',
      remainingToday: body.remainingToday,
      dailyLimit: body.dailyLimit,
    }
  } catch (err: unknown) {
    if ((err as DOMException)?.name === 'AbortError') return { ok: false, reason: 'upstream', error: 'Request timed out. Try a smaller snippet.' }
    if (err instanceof TypeError) {
      return {
        ok: false,
        reason: 'upstream',
        error: 'Could not reach the CodeNote AI proxy. If running locally, start the app with "npx vercel dev" so /api functions are served.',
      }
    }
    return { ok: false, reason: 'upstream', error: err instanceof Error ? err.message : String(err) }
  }
}
