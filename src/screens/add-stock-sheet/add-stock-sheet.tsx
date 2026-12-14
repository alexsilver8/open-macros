import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Field } from '@/components/field/field'
import { Icon } from '@/components/icon/icon'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Sheet } from '@/components/sheet/sheet'
import type { CloseSheet } from '@/components/sheet/sheet.types'
import { Stepper } from '@/components/stepper/stepper'
import { useAddStock, useSaveFood } from '@/lib/data/queries'
import { searchLibrary } from '@/lib/library'
import { pieceLabel } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { Food } from '@/lib/types'
import type { AddStockSheetProps } from '@/screens/add-stock-sheet/add-stock-sheet.types'

function PickFood({ foods, onPick, onScan }: Pick<AddStockSheetProps, 'foods' | 'onPick' | 'onScan'>) {
  const [query, setQuery] = useState('')
  const matches = query.trim()
    ? searchLibrary(query, foods, []).flatMap((r) => (r.kind === 'food' ? [r.food] : []))
    : foods
  return (
    <>
      <button
        type="button"
        onClick={onScan}
        className="flex h-14 items-center justify-center gap-2 rounded-[20px] bg-brand-fill text-[15px] font-semibold text-white active:scale-[0.98]"
      >
        <Icon name="barcode" />
        Scan a barcode
      </button>
      <Field label="Or pick from your library" value={query} onChange={setQuery} placeholder="Search foods" />
      <ul className="-mt-2 max-h-[40dvh] overflow-y-auto rounded-[20px] bg-soft">
        {matches.map((food) => (
          <li key={food.id} className="border-b border-line last:border-0">
            <button
              type="button"
              onClick={() => onPick(food)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-card"
            >
              <span className="truncate text-[15px] font-medium">{food.name}</span>
              <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
        {matches.length === 0 && <li className="px-4 py-4 text-center text-[13px] text-muted">No food called that yet.</li>}
      </ul>
      <Link
        to="/library/foods/new?stock=1"
        viewTransition
        className="flex h-12 items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-field text-[15px] font-medium"
      >
        <Icon name="plus" size={18} />
        New food
      </Link>
    </>
  )
}

function PackDetails({ food, onPick, onDone }: { food: Food; onPick: AddStockSheetProps['onPick']; onDone: () => void }) {
  const [expires, setExpires] = useState('')
  const [count, setCount] = useState('1')
  const [each, setEach] = useState(
    food.packSize !== null ? toInputValue(food.packSize) : food.unit === 'piece' ? '1' : '',
  )
  const [error, setError] = useState<string | null>(null)
  const add = useAddStock()
  const saveFood = useSaveFood()

  const unitLabel = food.unit === 'g' ? 'g' : pieceLabel(food.pieceName, 2)
  const submit = () => {
    const packs = Math.round(parseAmount(count) ?? 0)
    const amountEach = parseAmount(each)
    if (packs < 1) return setError('Add at least 1 pack')
    if (!amountEach) return setError(`Enter how much is in one pack, in ${unitLabel}`)
    setError(null)
    add.mutate(
      { foodId: food.id, expiresOn: expires || null, amountEach, count: packs },
      {
        onSuccess: () => {
          // Remember the pack size for next time, so this step is one tap.
          if (food.packSize === null) saveFood.mutate({ ...food, packSize: amountEach })
          onDone()
        },
        onError: () => setError('Couldn’t save. Check your connection and try again.'),
      },
    )
  }

  return (
    <>
      <button type="button" onClick={() => onPick(undefined)} className="-mt-3 self-start text-[13px] font-medium text-brand">
        Pick a different food
      </button>
      <label className="flex items-center justify-between px-1">
        <span className="text-[15px] text-muted">Expiry date</span>
        <input
          type="date"
          value={expires}
          onChange={(event) => setExpires(event.target.value)}
          className="h-11 rounded-xl bg-soft px-3.5 text-[15px] font-medium text-ink"
        />
      </label>
      <div className="flex items-center justify-between px-1">
        <span className="text-[15px] text-muted">How many packs</span>
        <Stepper label="packs" value={count} onChange={setCount} step={1} unitLabel="" size="small" />
      </div>
      <Field label="How much is in one pack" value={each} onChange={setEach} inputMode="decimal" suffix={unitLabel} />
      {error && (
        <p role="alert" className="-my-2 text-center text-[13px] text-danger">
          {error}
        </p>
      )}
      <PrimaryButton onClick={submit} busy={add.isPending}>
        Add to stock
      </PrimaryButton>
    </>
  )
}

export function AddStockSheet({ foods, food, onPick, onScan, onClose, onDone }: AddStockSheetProps) {
  const titleId = useId()
  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      {(close: CloseSheet) => (
        <>
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-[22px] font-semibold">
              {food ? food.name : 'Add stock'}
            </h2>
            <RoundButton label="Close" icon="x" tone="soft" onClick={() => close()} />
          </div>
          {food ? (
            <PackDetails key={food.id} food={food} onPick={onPick} onDone={() => close(onDone)} />
          ) : (
            <PickFood foods={foods} onPick={onPick} onScan={() => close(onScan)} />
          )}
        </>
      )}
    </Sheet>
  )
}
