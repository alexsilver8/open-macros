import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Icon } from '@/components/icon/icon'
import { RoundButton } from '@/components/round-button/round-button'
import { TopBar } from '@/components/top-bar/top-bar'
import { lookupBarcode } from '@/lib/barcode-lookup'
import { useFoods, useStock } from '@/lib/data/queries'
import { toDayKey } from '@/lib/dates'
import { findByBarcode } from '@/lib/library'
import { pieceLabel } from '@/lib/macros'
import { toInputValue } from '@/lib/numbers'
import { daysUntil, expiryLabel, formatPacks, stockGroups } from '@/lib/stock'
import { useNow } from '@/lib/use-now'
import type { FoodPrefill } from '@/screens/food-form/food-form.types'
import { AddStockSheet } from '@/screens/add-stock-sheet/add-stock-sheet'
import { BarcodeScanner } from '@/screens/barcode-scanner/barcode-scanner'
import { LinkBarcodeSheet } from '@/screens/link-barcode-sheet/link-barcode-sheet'
import { FoodStockSheet } from '@/screens/food-stock-sheet/food-stock-sheet'
import type { StockLookup, StockRowProps } from '@/screens/stock/stock.types'

function StockRow({ group, index, today, onOpen }: StockRowProps) {
  const { food } = group
  const unit = food.unit === 'g' ? 'g' : pieceLabel(food.pieceName, group.left)
  const urgent = group.nextExpiry !== null && daysUntil(group.nextExpiry, today) <= 3
  const detail =
    group.packs.length === 0
      ? 'All used up'
      : `${toInputValue(group.left)} ${unit} · ${group.nextExpiry ? expiryLabel(group.nextExpiry, today) : 'No expiry date'}`
  return (
    <li className="animate-row-in border-b border-line last:border-0" style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}>
      <button type="button" onClick={onOpen} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-soft">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-medium">{food.name}</span>
          <span className={`truncate text-xs ${urgent ? 'text-danger' : 'text-muted'}`}>{detail}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="text-[15px] font-semibold">{formatPacks(group.packsLeft)}</span>
          <Icon name="chevron-right" size={18} className="text-muted" />
        </span>
      </button>
    </li>
  )
}

export function Stock() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const today = toDayKey(useNow())
  const foods = useFoods()
  const stock = useStock()
  const foodList = foods.data ?? []
  const groups = stockGroups(stock.data ?? [], foodList)
  const low = groups.filter((g) => g.runningLow)

  // `?add=<food id>` opens Add stock for that food, such as straight after making it.
  const addParam = params.get('add')
  const [adding, setAdding] = useState(addParam !== null)
  const [pickedId, setPickedId] = useState<string | undefined>(addParam ?? undefined)
  const [openId, setOpenId] = useState<string | null>(null)
  const [linking, setLinking] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [lookup, setLookup] = useState<StockLookup | null>(null)
  const picked = foodList.find((f) => f.id === pickedId)
  const open = groups.find((g) => g.food.id === openId)

  const closeAdding = () => {
    setAdding(false)
    setPickedId(undefined)
    if (addParam) setParams({}, { replace: true })
  }
  const startAdding = (foodId?: string) => {
    setPickedId(foodId)
    setAdding(true)
  }

  const newFood = (prefill: FoodPrefill) =>
    navigate('/library/foods/new?stock=1', { state: { prefill }, viewTransition: true })

  const lookUp = (barcode: string) => {
    setLookup({ barcode, status: 'loading' })
    lookupBarcode(barcode)
      .then((result) => {
        setLookup(null)
        newFood(
          result.found
            ? { barcode, found: true, name: result.name, per100g: result.per100g, pack: result.pack }
            : { barcode, found: false },
        )
      })
      .catch(() => setLookup({ barcode, status: 'error' }))
  }

  // A food you already have goes straight to the date step. A new barcode asks which
  // item it is first, so other brands count as one item; or a new food is set up.
  const onScanned = (barcode: string) => {
    setScanning(false)
    const saved = findByBarcode(foodList, barcode)
    if (saved) startAdding(saved.id)
    else if (foodList.length > 0) setLinking(barcode)
    else lookUp(barcode)
  }

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <TopBar
        title="Stock"
        left={<RoundButton label="Back to today" icon="chevron-left" to="/" />}
        right={<RoundButton label="Add stock" icon="plus" tone="brand" onClick={() => startAdding()} />}
      />

      {lookup && (
        <div role="status" className="mx-5 mt-3 animate-fade-in rounded-[20px] bg-card px-4 py-3.5">
          {lookup.status === 'loading' ? (
            <p className="flex items-center gap-2.5 text-[15px]">
              <span className="size-2 animate-pulse rounded-full bg-brand" />
              Looking up {lookup.barcode}…
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-[15px]">Couldn’t look up {lookup.barcode}. Check your connection.</p>
              <div className="flex gap-4">
                <button type="button" onClick={() => lookUp(lookup.barcode)} className="h-11 text-[15px] font-semibold text-brand">
                  Try again
                </button>
                <button type="button" onClick={() => newFood({ barcode: lookup.barcode, found: false })} className="h-11 text-[15px] font-medium">
                  Type it in myself
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {stock.isError || foods.isError ? (
        <div className="mx-5 mt-4 flex flex-col items-center gap-3 rounded-[20px] bg-card px-4 py-6 text-center">
          <p className="text-[15px]">Couldn’t load your stock.</p>
          <button type="button" onClick={() => stock.refetch()} className="text-[15px] font-semibold text-brand">
            Try again
          </button>
        </div>
      ) : stock.isPending || foods.isPending ? (
        <div className="mx-5 mt-4 h-40 rounded-[20px] bg-card" aria-label="Loading" />
      ) : groups.length === 0 ? (
        <div className="mx-5 mt-4 flex flex-col items-center gap-3 rounded-[20px] bg-card px-4 py-6 text-center">
          <p className="text-[15px] font-medium">Nothing in stock yet</p>
          <p className="text-[13px] text-muted">
            Scan what you buy and pick its expiry date. Logging food takes it off here by itself.
          </p>
          <button type="button" onClick={() => setScanning(true)} className="flex h-11 items-center gap-2 text-[15px] font-semibold text-brand">
            <Icon name="barcode" size={18} />
            Scan your first item
          </button>
        </div>
      ) : (
        <>
          {low.length > 0 && (
            <section className="mx-5 mt-4">
              <h2 className="mb-2 text-[15px] font-semibold">Running low</h2>
              <ul className="overflow-hidden rounded-[20px] bg-card">
                {low.map((group, index) => (
                  <StockRow key={group.food.id} group={group} index={index} today={today} onOpen={() => setOpenId(group.food.id)} />
                ))}
              </ul>
            </section>
          )}
          <section className="mx-5 mt-4">
            <h2 className="mb-2 text-[15px] font-semibold">{low.length > 0 ? 'Everything' : 'In stock'}</h2>
            <ul className="overflow-hidden rounded-[20px] bg-card">
              {groups.map((group, index) => (
                <StockRow key={group.food.id} group={group} index={index} today={today} onOpen={() => setOpenId(group.food.id)} />
              ))}
            </ul>
          </section>
        </>
      )}

      {scanning && <BarcodeScanner onDetected={onScanned} onClose={() => setScanning(false)} />}
      {linking && (
        <LinkBarcodeSheet
          barcode={linking}
          foods={foodList}
          onLinked={(food) => {
            setLinking(null)
            startAdding(food.id)
          }}
          onNew={() => {
            const barcode = linking
            setLinking(null)
            lookUp(barcode)
          }}
          onClose={() => setLinking(null)}
        />
      )}
      {adding && (foods.isSuccess || !pickedId) && (
        <AddStockSheet
          foods={foodList}
          food={picked}
          onPick={(food) => setPickedId(food?.id)}
          onScan={() => {
            closeAdding()
            setScanning(true)
          }}
          onClose={closeAdding}
          onDone={closeAdding}
        />
      )}
      {open && (
        <FoodStockSheet
          group={open}
          today={today}
          onClose={() => setOpenId(null)}
          onAddMore={() => {
            setOpenId(null)
            startAdding(open.food.id)
          }}
        />
      )}
    </div>
  )
}
