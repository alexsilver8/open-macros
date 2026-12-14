import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { Ring } from '@/components/ring/ring'
import { signInWithGoogle, useAuth } from '@/lib/data/auth'

export function Login() {
  const auth = useAuth()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(params.get('error_description'))

  if (auth.status === 'signed-in') return <Navigate to="/" replace />

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in didn’t start. Try again.')
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-[calc(100dvh-env(safe-area-inset-top))] flex-col justify-center px-6 pb-[env(safe-area-inset-bottom)]">
      <div className="mb-10 flex flex-col items-center gap-4 text-center">
        <Ring size={72} stroke={10} value={0.68} colorClass="text-brand" label="open-macros" />
        <h1 className="font-display text-3xl font-semibold">open-macros</h1>
        <p className="text-[15px] text-muted">Log in to track today’s food.</p>
      </div>
      <div className="flex flex-col gap-3">
        <PrimaryButton onClick={signIn} busy={busy}>
          {busy ? 'Opening Google…' : 'Continue with Google'}
        </PrimaryButton>
        <p className="text-center text-[13px] text-muted">Only your account can sign in.</p>
        {error && (
          <p role="alert" className="text-center text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>
    </main>
  )
}
