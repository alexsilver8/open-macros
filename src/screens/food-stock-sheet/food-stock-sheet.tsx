import { useId, useState } from 'react'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Sheet } from '@/components/sheet/sheet'
import { Stepper } from '@/components/stepper/stepper'
import { useBinPack, useFixPack, useSaveFood } from '@/lib/data/queries'
import { pieceLabel } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import { daysUntil, expiryLabel, formatPacks, packLeft } from '@/lib/stock'
import type { FoodStockSheetProps, PackRowProps } from '@/screens/food-stock-sheet/food-stock-sheet.types'

function PackRow({ pack, unitLabel, today }: PackRowProps) {
  const [fixing, setFixing] = useState(false)
  const [confirmBin, setConfirmBin] = useState(false)
  const [left, setLeft] = useState(toInputValue(packLeft(pack)))
  const [error, setError] = useState<string | null>(null)
  const fix = useFixPack()
  const bin = useBinPack()
  const urgent = pack.expiresOn !== null && daysUntil(pack.expiresOn, today) <= 3

  const saveFix = () => {
    const value = parseAmount(left)
    if (value === null) return setError('Enter a number')
    fix.mutate(
      { pack, left: value },
      { onSuccess: () => setFixing(false), onError: () => setError('Couldn’t save. Try again.') },
    )
  }

  const binIt = () => {
    if (!confirmBin) return setConfirmBin(true)
    bin.mutate(pack.id, { onError: () => setError('Couldn’t bin it. Try again.') })
  }

  return (
    <li className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className={`text-[15px] font-medium ${urgent ? 'text-danger' : ''}`}>{expiryLabel(pack.expiresOn, today)}</span>
        <span className="shrink-0 text-[13px] text-muted">
          {toInputValue(packLeft(pack))} of {toInputValue(pack.amountStart)} {unitLabel} left
        </span>
      </div>
      {fixing ? (
        <div className="flex items-center justify-between gap-2">
          <Stepper label="amount left" value={left} onChange={setLeft} step={unitLabel === 'g' ? 10 : 1} unitLabel={unitLabel} size="small" />
          <button type="button" onClick={saveFix} className="h-11 px-2 text-[15px] font-semibold text-brand">
            {fix.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : (
        <div className="flex gap-5">
          <button type="button" onClick={() => setFixing(true)} className="h-9 text-[13px] font-medium">
            Fix amount
          </button>
          <button type="button" onClick={binIt} className="h-9 text-[13px] font-medium text-danger">
            {confirmBin ? 'Tap again to bin it' : 'Bin it'}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </li>
  )
}

export function FoodStockSheet({ group, today, onAddMore, onClose }: FoodStockSheetProps) {
  const titleId = useId()
  const { food } = group
  const [keep, setKeep] = useState(toInputValue(food.keepAtLeast))
  const saveFood = useSaveFood()
  const unitLabel = food.unit === 'g' ? 'g' : pieceLabel(food.pieceName, 2)

  // Saved as you change it, so there's no extra button to remember.
  const changeKeep = (value: string) => {
    setKeep(value)
    const n = parseAmount(value)
    if (n !== null && n !== food.keepAtLeast) saveFood.mutate({ ...food, keepAtLeast: n })
  }

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      {(close) => (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-[22px] font-semibold">
                {food.name}
              </h2>
              <p className="text-[13px] text-muted">
                {formatPacks(group.packsLeft)} · {toInputValue(group.left)} {unitLabel} left
              </p>
            </div>
            <RoundButton label="Close" icon="x" tone="soft" onClick={() => close()} />
          </div>

          {group.packs.length > 0 ? (
            <ul className="overflow-hidden rounded-[20px] bg-soft">
              {group.packs.map((pack) => (
                <PackRow key={pack.id} pack={pack} unitLabel={unitLabel} today={today} />
              ))}
            </ul>
          ) : (
            <p className="rounded-[20px] bg-soft px-4 py-4 text-center text-[15px]">All used up.</p>
          )}

          <div className="flex items-center justify-between px-1">
            <span className="flex flex-col">
              <span className="text-[15px]">Running low below</span>
              <span className="text-[13px] text-muted">Packs to keep at home. 0 turns it off.</span>
            </span>
            <Stepper label="packs to keep" value={keep} onChange={changeKeep} step={1} unitLabel="" size="small" />
          </div>

          <PrimaryButton onClick={() => close(onAddMore)}>Add more</PrimaryButton>
        </>
      )}
    </Sheet>
  )
}
