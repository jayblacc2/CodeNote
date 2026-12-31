// Auth state for built-in AI (Supabase session JWT — revocable, short-lived, never an AI provider key).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSupabase, isAuthConfigured, getAccessToken } from '../lib/supabase'

export interface AuthApi {
  configured: boolean
  ready: boolean
  email: string | null
  userId: string | null
  signInWithEmail: (email: string) => Promise<{ ok: boolean; error?: string }>
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>
  signOut: () => Promise<void>
  getAccessToken: () => Promise<string | null>
}

const AuthContext = createContext<AuthApi>({
  configured: false,
  ready: true,
  email: null,
  userId: null,
  signInWithEmail: async () => ({ ok: false, error: 'Auth is not configured.' }),
  signInWithGoogle: async () => ({ ok: false, error: 'Auth is not configured.' }),
  signOut: async () => {},
  getAccessToken: async () => null,
})

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!isAuthConfigured)

  useEffect(() => {
    if (!isAuthConfigured) return
    let active = true
    let unsubscribe: (() => void) | undefined

    getSupabase().then(sb => {
      if (!sb || !active) return
      sb.auth.getSession().then(({ data }) => {
        if (!active) return
        setSession(data.session)
        setReady(true)
      })
      const { data: sub } = sb.auth.onAuthStateChange((_event, next) => {
        if (!active) return
        setSession(next)
        setReady(true)
      })
      unsubscribe = () => sub.subscription.unsubscribe()
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  const redirectTo = useMemo(
    () => (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}#/settings` : undefined),
    [],
  )

  const signInWithEmail = useCallback(async (email: string) => {
    const sb = await getSupabase()
    if (!sb) return { ok: false, error: 'Supabase auth is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.' }
    const trimmed = email.trim()
    if (!trimmed) return { ok: false, error: 'Enter your email address.' }
    const { error } = await sb.auth.signInWithOtp({
      email: trimmed,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
    })
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  }, [redirectTo])

  const signInWithGoogle = useCallback(async () => {
    const sb = await getSupabase()
    if (!sb) return { ok: false, error: 'Supabase auth is not configured yet.' }
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    })
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  }, [redirectTo])

  const signOut = useCallback(async () => {
    const sb = await getSupabase()
    if (!sb) return
    await sb.auth.signOut()
    setSession(null)
  }, [])

  const value = useMemo<AuthApi>(() => ({
    configured: isAuthConfigured,
    ready,
    email: session?.user?.email ?? null,
    userId: session?.user?.id ?? null,
    signInWithEmail,
    signInWithGoogle,
    signOut,
    getAccessToken,
  }), [ready, session, signInWithEmail, signInWithGoogle, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
