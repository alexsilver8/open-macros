import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useNavigate } from 'react-router'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { TopBar } from '@/components/top-bar/top-bar'
import { signOut, useAuth } from '@/lib/data/auth'
import { useSaveTargets, useTargets } from '@/lib/data/queries'
import { isDemo } from '@/lib/data/supabase'
import { formatKcal, kcalFromMacros } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { TargetRowProps, TargetsFormProps } from '@/screens/settings/settings.types'

function TargetRow({ label, value, unit, onChange, dotClass }: TargetRowProps) {
  const id = useId()
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-1.5 pr-2 pl-4 last:border-0">
      <label htmlFor={id} className="flex items-center gap-2 text-[15px] font-medium">
        {dotClass && <span aria-hidden="true" className={`size-2.5 rounded-full bg-current ${dotClass}`} />}
        {label}
      </label>
      <span className="flex items-center gap-1.5">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-20 rounded-[10px] bg-soft px-2.5 text-right text-base font-semibold outline-none focus:ring-2 focus:ring-brand"
        />
        <span className="w-8 text-sm text-muted">{unit}</span>
      </span>
    </li>
  )
}

function TargetsForm({ targets }: TargetsFormProps) {
  const save = useSaveTargets()
  const [kcal, setKcal] = useState(toInputValue(targets.kcal))
  const [protein, setProtein] = useState(toInputValue(targets.protein))
  const [carbs, setCarbs] = useState(toInputValue(targets.carbs))
  const [fat, setFat] = useState(toInputValue(targets.fat))
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  const parsed = {
    kcal: parseAmount(kcal),
    protein: parseAmount(protein),
    carbs: parseAmount(carbs),
    fat: parseAmount(fat),
  }
  const valid = Object.values(parsed).every((n) => n !== null)

  const submit = () => {
    if (!valid) {
      setMessage({ text: 'Enter a number for each target', error: true })
      return
    }
    save.mutate(
      { kcal: parsed.kcal ?? 0, protein: parsed.protein ?? 0, carbs: parsed.carbs ?? 0, fat: parsed.fat ?? 0 },
      {
        onSuccess: () => setMessage({ text: 'Targets saved', error: false }),
        onError: () => setMessage({ text: 'Couldn’t save. Check your connection and try again.', error: true }),
      },
    )
  }

  const change = (set: (value: string) => void) => (value: string) => {
    set(value)
    setMessage(null)
  }

  return (
    <section className="mx-5 mt-4">
      <h2 className="mb-2 text-[13px] font-medium text-muted">Daily targets</h2>
      <ul className="overflow-hidden rounded-[20px] bg-card">
        <TargetRow label="Calories" value={kcal} unit="kcal" onChange={change(setKcal)} />
        <TargetRow label="Protein" value={protein} unit="g" onChange={change(setProtein)} dotClass="text-protein" />
        <TargetRow label="Carbs" value={carbs} unit="g" onChange={change(setCarbs)} dotClass="text-carbs" />
        <TargetRow label="Fat" value={fat} unit="g" onChange={change(setFat)} dotClass="text-fat" />
      </ul>
      {valid && (
        <p className="mx-1 mt-2 text-[13px] text-muted">
          Your macros add up to{' '}
          {formatKcal(kcalFromMacros({ protein: parsed.protein ?? 0, carbs: parsed.carbs ?? 0, fat: parsed.fat ?? 0 }))} kcal.
        </p>
      )}
      <div className="mt-4">
        <PrimaryButton onClick={submit} busy={save.isPending}>
          Save targets
        </PrimaryButton>
      </div>
      {message && (
        <p role="status" className={`mt-2 text-center text-[13px] ${message.error ? 'text-danger' : 'text-brand'}`}>
          {message.text}
        </p>
      )}
    </section>
  )
}

export function Settings() {
  const auth = useAuth()
  const targets = useTargets()
  const client = useQueryClient()
  const navigate = useNavigate()

  const logOut = async () => {
    await signOut()
    client.clear()
    navigate('/login', { replace: true, viewTransition: true })
  }

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <TopBar title="Settings" left={<RoundButton label="Back to today" icon="chevron-left" to="/" />} />

      {targets.isError ? (
        <p className="mx-5 mt-4 rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
          Couldn’t load your targets. Check your connection and try again.
        </p>
      ) : targets.data ? (
        <TargetsForm targets={targets.data} />
      ) : (
        <div className="mx-5 mt-4 h-56 rounded-[20px] bg-card" aria-label="Loading" />
      )}

      <section className="mx-5 mt-6">
        <h2 className="mb-2 text-[13px] font-medium text-muted">Account</h2>
        <div className="flex flex-col gap-0.5 rounded-[20px] bg-card px-4 py-3.5">
          {isDemo ? (
            <>
              <span className="text-[15px] font-medium">Demo mode</span>
              <span className="text-[13px] text-muted">Everything stays in this browser.</span>
            </>
          ) : (
            <>
              <span className="text-[13px] text-muted">Signed in with Google</span>
              <span className="truncate text-[15px] font-medium">
                {auth.status === 'signed-in' ? auth.account.email : ''}
              </span>
            </>
          )}
        </div>
        <div className="mt-3">
          <PrimaryButton tone="outline" onClick={logOut}>
            Log out
          </PrimaryButton>
        </div>
      </section>
    </div>
  )
}
