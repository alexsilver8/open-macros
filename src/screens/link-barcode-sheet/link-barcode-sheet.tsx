import { useId, useState } from 'react'
import { Field } from '@/components/field/field'
import { Icon } from '@/components/icon/icon'
import { RoundButton } from '@/components/round-button/round-button'
import { Sheet } from '@/components/sheet/sheet'
import { useSaveFood } from '@/lib/data/queries'
import { linkBarcode, searchLibrary } from '@/lib/library'
import type { LinkBarcodeSheetProps } from '@/screens/link-barcode-sheet/link-barcode-sheet.types'

/**
 * The first time a barcode is scanned: is it another brand of something you
 * already have, like rice or pasta? Picking one links the barcode to it, so
 * stock, logging and the kitchen scale all count it as that item from now on.
 */
export function LinkBarcodeSheet({ barcode, foods, onLinked, onNew, onClose }: LinkBarcodeSheetProps) {
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const save = useSaveFood()
  const matches = query.trim()
    ? searchLibrary(query, foods, []).flatMap((r) => (r.kind === 'food' ? [r.food] : []))
    : foods

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      {(close) => (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id={titleId} className="text-[22px] font-semibold">
                Which item is this?
              </h2>
              <p className="text-[13px] text-muted">New barcode {barcode}. Pick it once and it’s remembered.</p>
            </div>
            <RoundButton label="Close" icon="x" tone="soft" onClick={() => close()} />
          </div>
          <button
            type="button"
            onClick={() => close(onNew)}
            className="flex h-14 items-center justify-center gap-2 rounded-[20px] bg-brand-fill text-[15px] font-semibold text-white active:scale-[0.98]"
          >
            <Icon name="plus" size={18} />
            It’s a new item
          </button>
          <Field label="Or another brand of" value={query} onChange={setQuery} placeholder="Search foods" />
          <ul className="-mt-2 max-h-[40dvh] overflow-y-auto rounded-[20px] bg-soft">
            {matches.map((food) => (
              <li key={food.id} className="border-b border-line last:border-0">
                <button
                  type="button"
                  disabled={save.isPending}
                  onClick={() => {
                    setError(null)
                    save.mutate(linkBarcode(food, barcode), {
                      onSuccess: (saved) => close(() => onLinked(saved)),
                      onError: () => setError('Couldn’t save. Has the latest database update been run?'),
                    })
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-card"
                >
                  <span className="truncate text-[15px] font-medium">{food.name}</span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="px-4 py-4 text-center text-[13px] text-muted">No food called that yet.</li>}
          </ul>
          {error && (
            <p role="alert" className="-my-2 text-center text-[13px] text-danger">
              {error}
            </p>
          )}
        </>
      )}
    </Sheet>
  )
}
