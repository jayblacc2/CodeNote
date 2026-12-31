import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { Redis } from '@upstash/redis'

export const maxDuration = 60

const MAX_CODE_CHARS = 20_000
const MAX_MODEL_TOKENS = 4096
const UPSTREAM_TIMEOUT_MS = 50_000
const DEFAULT_DAILY_LIMIT = 20
const QUOTA_TTL_SECONDS = 60 * 60 * 48 // 48h safety window on per-day counter keys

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

// Reuse clients across warm invocations
let cachedAuthClient: SupabaseClient | null = null
let cachedRedis: Redis | null | undefined

function getAuthClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) return null
  if (!cachedAuthClient) {
    cachedAuthClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  }
  return cachedAuthClient
}

function getRedis(): Redis | null {
  if (cachedRedis !== undefined) return cachedRedis
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  cachedRedis = url && token ? new Redis({ url, token }) : null
  return cachedRedis
}

function getProviderApiKey(): string | undefined {
  return process.env.AI_API_KEY || process.env.OPENAI_API_KEY
}

/**
 * Resolves the OpenAI-compatible base URL from server env only.
 * Normalizes trailing slashes and accidentally pasted `/chat/completions` suffixes.
 * Requires HTTPS (allows plain HTTP only for localhost loopback models like Ollama/LM Studio)
 * so the server API key can never be sent in cleartext.
 */
function resolveBaseUrl(): string | null {
  const raw = (process.env.AI_BASE_URL || 'https://api.openai.com/v1')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
  try {
    const u = new URL(raw)
    const isLoopback = u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
    if (u.protocol !== 'https:' && !isLoopback) return null
    return raw
  } catch {
    return null
  }
}

function getDailyLimit(): number {
  const n = Number(process.env.AI_DAILY_LIMIT)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_DAILY_LIMIT
}

function quotaKey(userId: string): string {
  const day = new Date().toISOString().slice(0, 10)
  return `codenote:ai:daily:${userId}:${day}`
}

async function readUsage(redis: Redis, userId: string): Promise<number> {
  const raw = await redis.get(quotaKey(userId))
  const n = Number(raw ?? 0)
  return Number.isFinite(n) && n > 0 ? n : 0
}

async function incrementUsage(redis: Redis, userId: string): Promise<number> {
  const key = quotaKey(userId)
  const script = `
    local c = redis.call('INCR', KEYS[1])
    if c == 1 then
      redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
    return c
  `
  return Number(await redis.eval(script, [key], [String(QUOTA_TTL_SECONDS)]))
}

async function refundUsage(redis: Redis, userId: string): Promise<void> {
  try {
    await redis.decr(quotaKey(userId))
  } catch {
    // Best-effort refund; never mask the original upstream error.
  }
}

function isAllowedOrigin(req: VercelRequest): boolean {
  const origin = req.headers.origin
  if (!origin) return true // Non-browser clients still must pass JWT + quota checks.
  try {
    const originHost = new URL(origin).host
    const forwarded = req.headers['x-forwarded-host']
    const reqHost = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || req.headers.host
    if (reqHost && originHost === reqHost) return true
    const extra = (process.env.AI_ALLOWED_ORIGINS || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
    return extra.includes(origin)
  } catch {
    return false
  }
}

async function getUserFromRequest(req: VercelRequest): Promise<User | null> {
  const supabase = getAuthClient()
  if (!supabase) return null
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) return null
  const token = header.slice('Bearer '.length).trim()
  if (!token) return null
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return null
  return data.user
}

function parseRefactorOutput(content: string): { code: string; explanation: string } {
  const codeMatch = content.match(/<CODE>([\s\S]*?)<\/CODE>/i)
  const notesMatch = content.match(/<NOTES>([\s\S]*?)<\/NOTES>/i)
  if (!codeMatch) {
    return { code: content.trim(), explanation: '' }
  }
  return {
    code: codeMatch[1].trim().replace(/^```[\w-]*\n?/, '').replace(/\n```$/, ''),
    explanation: notesMatch ? notesMatch[1].trim() : '',
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ ok: false, reason: 'method', error: 'Method not allowed.' })
  }

  if (!isAllowedOrigin(req)) {
    return res.status(403).json({ ok: false, reason: 'origin', error: 'Cross-origin requests are not allowed.' })
  }

  const authClient = getAuthClient()
  const redis = getRedis()
  const apiKey = getProviderApiKey()

  if (!authClient) {
    return res.status(503).json({
      ok: false,
      reason: 'config',
      error: 'Server auth is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in your deployment environment.',
    })
  }
  if (!redis) {
    return res.status(503).json({
      ok: false,
      reason: 'config',
      error: 'AI usage quota storage is not configured. Connect an Upstash Redis / Vercel KV database to the deployment.',
    })
  }

  // ── Authenticate caller via Supabase JWT ──────────────────────────────
  let user: User | null = null
  try {
    user = await getUserFromRequest(req)
  } catch {
    user = null
  }
  if (!user) {
    return res.status(401).json({
      ok: false,
      reason: 'auth',
      error: 'Sign in to use AI refactoring. Your session may have expired.',
    })
  }

  const dailyLimit = getDailyLimit()

  // ── GET: read-only quota / connection status (consumes nothing) ────────
  if (req.method === 'GET') {
    try {
      const used = await readUsage(redis, user.id)
      return res.status(200).json({
        ok: true,
        dailyLimit,
        usedToday: Math.min(used, dailyLimit),
        remainingToday: Math.max(0, dailyLimit - used),
      })
    } catch {
      return res.status(503).json({
        ok: false,
        reason: 'config',
        error: 'Could not reach the quota service. Please try again shortly.',
      })
    }
  }

  // ── POST: refactor code ───────────────────────────────────────────────
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      reason: 'config',
      error: 'AI provider key is not configured on the server (AI_API_KEY or OPENAI_API_KEY).',
    })
  }

  const baseUrl = resolveBaseUrl()
  if (!baseUrl) {
    return res.status(503).json({
      ok: false,
      reason: 'config',
      error: 'AI_BASE_URL on the server must be a valid HTTPS URL (HTTP is only allowed for localhost).',
    })
  }

  const body = req.body
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, reason: 'validation', error: 'Expected a JSON body.' })
  }
  const code = typeof body.code === 'string' ? body.code : ''
  const language = typeof body.language === 'string' ? body.language.slice(0, 50) : 'plaintext'

  if (!code.trim()) {
    return res.status(400).json({ ok: false, reason: 'validation', error: 'No code provided to refactor.' })
  }
  if (code.length > MAX_CODE_CHARS) {
    return res.status(400).json({
      ok: false,
      reason: 'validation',
      error: `Snippet is too large (limit is ${MAX_CODE_CHARS.toLocaleString()} characters).`,
    })
  }

  // ── Atomically consume quota before spending tokens ───────────────────
  let usedAfter: number
  try {
    usedAfter = await incrementUsage(redis, user.id)
  } catch {
    // Fail closed: never allow unthrottled spending if quota tracking is unavailable.
    return res.status(503).json({
      ok: false,
      reason: 'config',
      error: 'Quota service is temporarily unavailable. Please try again shortly.',
    })
  }

  if (usedAfter > dailyLimit) {
    return res.status(429).json({
      ok: false,
      reason: 'quota',
      dailyLimit,
      usedToday: dailyLimit,
      remainingToday: 0,
      error: `Daily refactor limit reached (${dailyLimit} per day). Your allowance resets at midnight UTC.`,
    })
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  const model = process.env.AI_MODEL || 'gpt-4o-mini'

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: MAX_MODEL_TOKENS,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Language: ${language}\n\nRefactor this code:\n\n${code}` },
        ],
      }),
      signal: controller.signal,
    })

    if (!upstream.ok) {
      await refundUsage(redis, user.id)
      if (upstream.status === 429) {
        return res.status(503).json({
          ok: false,
          reason: 'upstream',
          error: 'The AI provider is busy right now (rate limit). Please try again in a moment — your quota was not used.',
        })
      }
      return res.status(502).json({
        ok: false,
        reason: 'upstream',
        error: `The AI provider returned an error (HTTP ${upstream.status}) from ${baseUrl}. Your quota was not used.`,
      })
    }

    const data = (await upstream.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const content: string | undefined = data?.choices?.[0]?.message?.content
    if (!content) {
      await refundUsage(redis, user.id)
      return res.status(502).json({
        ok: false,
        reason: 'upstream',
        error: 'The model returned an empty response. Your quota was not used.',
      })
    }

    const parsed = parseRefactorOutput(content)
    if (!parsed.code) {
      await refundUsage(redis, user.id)
      return res.status(502).json({
        ok: false,
        reason: 'upstream',
        error: 'The model returned an empty code block. Your quota was not used.',
      })
    }

    return res.status(200).json({
      ok: true,
      code: parsed.code,
      explanation: parsed.explanation,
      dailyLimit,
      usedToday: usedAfter,
      remainingToday: Math.max(0, dailyLimit - usedAfter),
    })
  } catch (err: unknown) {
    await refundUsage(redis, user.id)
    const aborted = (err as DOMException)?.name === 'AbortError'
    return res.status(aborted ? 504 : 502).json({
      ok: false,
      reason: 'upstream',
      error: aborted
        ? 'The AI request timed out. Please try a smaller snippet — your quota was not used.'
        : 'Could not reach the AI provider. Your quota was not used.',
    })
  } finally {
    clearTimeout(timer)
  }
}
