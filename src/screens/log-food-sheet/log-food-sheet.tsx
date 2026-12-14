import { useId, useState } from 'react'
import { MacroSummary } from '@/components/macro-summary/macro-summary'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Sheet } from '@/components/sheet/sheet'
import type { CloseSheet } from '@/components/sheet/sheet.types'
import { Stepper } from '@/components/stepper/stepper'
import { useDeleteEntry, useSaveEntry } from '@/lib/data/queries'
import { atTime, defaultTime, toTimeValue } from '@/lib/dates'
import { formatGrams, formatKcal, macrosFor, pieceLabel } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { LogFoodSheetProps } from '@/screens/log-food-sheet/log-food-sheet.types'

export function LogFoodSheet({ item, day, entry, onClose, onDone }: LogFoodSheetProps) {
  const titleId = useId()
  const [amount, setAmount] = useState(toInputValue(item.amount))
  const [time, setTime] = useState(() =>
    entry ? toTimeValue(new Date(entry.eatenAt)) : defaultTime(day, new Date()),
  )
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveEntry()
  const remove = useDeleteEntry()

  const parsed = parseAmount(amount)
  const macros = macrosFor(item.per, item.unit, parsed ?? 0)
  const unitLabel = item.unit === 'g' ? 'g' : pieceLabel(item.pieceName, parsed ?? 0)
  const per = item.unit === 'g' ? 'Per 100 g' : `Per ${pieceLabel(item.pieceName, 1)}`

  const submit = (close: CloseSheet) => {
    if (parsed === null || parsed === 0) {
      setError('Enter an amount')
      return
    }
    setError(null)
    save.mutate(
      {
        id: entry?.id,
        eatenAt: atTime(day, time),
        name: item.name,
        kind: 'food',
        mealId: null,
        items: [{ ...item, amount: parsed }],
      },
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
            {item.name}
          </h2>
          <p className="text-[13px] text-muted">
            {per} · {formatKcal(item.per.kcal)} kcal · P {formatGrams(item.per.protein)} C{' '}
            {formatGrams(item.per.carbs)} F {formatGrams(item.per.fat)}
          </p>
        </div>
        <RoundButton label="Close" icon="x" tone="soft" onClick={() => close()} />
      </div>

      <Stepper
        label={item.name}
        value={amount}
        onChange={(value) => {
          setAmount(value)
          setError(null)
        }}
        step={item.unit === 'g' ? 10 : 1}
        unitLabel={unitLabel}
        size="large"
      />

      <MacroSummary macros={macros} />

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
        {entry ? 'Save' : `Log ${formatKcal(macros.kcal)} kcal`}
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
