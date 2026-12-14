import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Account } from '@/lib/data/repo.types'
import { isDemo, supabase } from '@/lib/data/supabase'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; account: Account }

// Demo mode: a pretend account whose signed-in flag lives in this browser.
const DEMO_KEY = 'open-macros-demo-signed-out'
const demoListeners = new Set<() => void>()

function demoSignedIn(): boolean {
  try {
    return localStorage.getItem(DEMO_KEY) !== '1'
  } catch {
    return true
  }
}

function setDemoSignedIn(signedIn: boolean) {
  try {
    if (signedIn) localStorage.removeItem(DEMO_KEY)
    else localStorage.setItem(DEMO_KEY, '1')
  } catch {
    // Without storage the demo just stays signed in.
  }
  demoListeners.forEach((listener) => listener())
}

function subscribeDemo(listener: () => void) {
  demoListeners.add(listener)
  return () => demoListeners.delete(listener)
}

export function useAuth(): AuthState {
  const demo = useSyncExternalStore(subscribeDemo, demoSignedIn)
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    if (!supabase) return
    const toState = (email: string | undefined | null, hasSession: boolean): AuthState =>
      hasSession ? { status: 'signed-in', account: { email: email ?? '' } } : { status: 'signed-out' }

    supabase.auth.getSession().then(({ data }) => {
      setState(toState(data.session?.user.email, Boolean(data.session)))
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(toState(session?.user.email, Boolean(session)))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (isDemo) {
    return demo ? { status: 'signed-in', account: { email: 'Demo mode' } } : { status: 'signed-out' }
  }
  return state
}

export async function signInWithGoogle(): Promise<void> {
  if (isDemo || !supabase) {
    setDemoSignedIn(true)
    return
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  if (error) throw new Error(error.message)
}

export async function signOut(): Promise<void> {
  if (isDemo || !supabase) {
    setDemoSignedIn(false)
    return
  }
  await supabase.auth.signOut()
}
