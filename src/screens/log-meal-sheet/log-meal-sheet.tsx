import { useId, useState } from 'react'
import { MacroSummary } from '@/components/macro-summary/macro-summary'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Sheet } from '@/components/sheet/sheet'
import type { CloseSheet } from '@/components/sheet/sheet.types'
import { Stepper } from '@/components/stepper/stepper'
import { useDeleteEntry, useSaveEntry } from '@/lib/data/queries'
import { atTime, defaultTime, toTimeValue } from '@/lib/dates'
import { addMacros, formatAmount, formatKcal, macrosFor, pieceLabel, ZERO } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { LogMealSheetProps } from '@/screens/log-meal-sheet/log-meal-sheet.types'

export function LogMealSheet({ name, mealId, items, savedAmounts, day, entry, onClose, onDone }: LogMealSheetProps) {
  const titleId = useId()
  const [amounts, setAmounts] = useState(() => items.map((item) => toInputValue(item.amount)))
  const [time, setTime] = useState(() =>
    entry ? toTimeValue(new Date(entry.eatenAt)) : defaultTime(day, new Date()),
  )
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveEntry()
  const remove = useDeleteEntry()

  const parsed = amounts.map((a) => parseAmount(a) ?? 0)
  const total = items
    .map((item, i) => macrosFor(item.per, item.unit, parsed[i]))
    .reduce(addMacros, ZERO)

  const submit = (close: CloseSheet) => {
    const kept = items.map((item, i) => ({ ...item, amount: parsed[i] })).filter((item) => item.amount > 0)
    if (kept.length === 0) {
      setError('Add an amount to at least one food')
      return
    }
    setError(null)
    save.mutate(
      { id: entry?.id, eatenAt: atTime(day, time), name, kind: 'meal', mealId, items: kept },
      { onSuccess: () => close(onDone), onError: () => setError('Couldn’t save. Check your connection and try again.') },
    )
  }

  const deleteEntry = (close: CloseSheet) => {
    if (!entry) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    remove.mutate(entry.id, {
      onSuccess: () => close(onDone),
      onError: () => setError('Couldn’t delete. Check your connection and try again.'),
    })
  }

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      {(close) => (
      <>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={titleId} className="text-[22px] font-semibold">
            {name}
          </h2>
          <p className="text-[13px] text-muted">
            {entry ? 'Logged meal' : 'Saved meal'} · change any amount for {entry ? 'this entry' : 'today'}
          </p>
        </div>
        <RoundButton label="Close" icon="x" tone="soft" onClick={() => close()} />
      </div>

      <ul className="flex flex-col">
        {items.map((item, i) => {
          const saved = savedAmounts?.[i]
          const changed = saved !== undefined && saved !== parsed[i]
          const perLine =
            item.unit === 'g'
              ? `${formatKcal(item.per.kcal)} kcal per 100 g`
              : `${formatKcal(item.per.kcal)} kcal per ${pieceLabel(item.pieceName, 1)}`
          return (
            <li
              key={`${item.foodId ?? item.name}-${i}`}
              className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-0"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-[15px] font-medium">{item.name}</span>
                <span className={`text-xs ${changed ? 'text-brand' : 'text-muted'}`}>
                  {changed ? `Saved: ${formatAmount(item.unit, saved, item.pieceName)}` : perLine}
                </span>
              </div>
              <Stepper
                label={item.name}
                value={amounts[i]}
                onChange={(value) => {
                  setAmounts((current) => current.map((a, j) => (j === i ? value : a)))
                  setError(null)
                }}
                step={item.unit === 'g' ? 10 : 1}
                unitLabel={item.unit === 'g' ? 'g' : 'pcs'}
                size="small"
              />
            </li>
          )
        })}
      </ul>

      <MacroSummary macros={total} />

      <label className="flex items-center justify-between px-1">
        <span className="text-[15px] text-muted">Time</span>
        <input
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value || time)}
          className="h-11 rounded-xl bg-soft px-3.5 text-[15px] font-medium text-ink"
        />
      </label>

      {error && (
        <p role="alert" className="-my-2 text-center text-[13px] text-danger">
          {error}
        </p>
      )}

      <PrimaryButton onClick={() => submit(close)} busy={save.isPending}>
        {entry ? 'Save' : `Log ${formatKcal(total.kcal)} kcal`}
      </PrimaryButton>
      {entry && (
        <PrimaryButton tone="danger" onClick={() => deleteEntry(close)} busy={remove.isPending}>
          {confirmDelete ? 'Tap again to delete' : 'Delete'}
        </PrimaryButton>
      )}
      </>
      )}
    </Sheet>
  )
}
