import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '@/components/icon/icon'
import { RoundButton } from '@/components/round-button/round-button'
import { lookupBarcode } from '@/lib/barcode-lookup'
import { useFoods, useMeals, useRecentEntries, useSaveFood } from '@/lib/data/queries'
import { findByBarcode, lastAmount, mealFoods, mostLogged, searchLibrary, type LibraryItem } from '@/lib/library'
import { addMacros, formatAmount, formatKcal, macrosFor, pieceLabel, toEntryItem, ZERO } from '@/lib/macros'
import { dayFromParams, newFoodPath, todayPath } from '@/lib/routes'
import { searchShopFoods } from '@/lib/shop-foods'
import type { Entry, Food, FoodDraft, Meal } from '@/lib/types'
import { LogFoodSheet } from '@/screens/log-food-sheet/log-food-sheet'
import { LogMealSheet } from '@/screens/log-meal-sheet/log-meal-sheet'
import { BarcodeScanner } from '@/screens/barcode-scanner/barcode-scanner'
import { LinkBarcodeSheet } from '@/screens/link-barcode-sheet/link-barcode-sheet'
import type { FoodPrefill } from '@/screens/food-form/food-form.types'
import type { Lookup, OpenSheet, ResultRowProps } from '@/screens/search/search.types'

function ResultRow({ index, title, isMeal, detail, kcal, onOpen }: ResultRowProps) {
  return (
    <li
      className="animate-row-in border-b border-line last:border-0"
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-soft"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-2 text-[15px] font-medium">
            <span className="truncate">{title}</span>
            {isMeal && <span className="shrink-0 rounded-md bg-soft px-1.5 text-xs font-medium">Meal</span>}
          </span>
          <span className="truncate text-xs text-muted">{detail}</span>
        </span>
        <span className="flex shrink-0 items-baseline gap-1">
          <span className="text-[15px] font-semibold">{formatKcal(kcal)}</span>
          <span className="text-xs text-muted">kcal</span>
        </span>
      </button>
    </li>
  )
}

function foodRow(food: Food, recent: Entry[], logged: Set<string>) {
  const amount = lastAmount(recent, food)
  const detail = logged.has(food.id)
    ? `${formatAmount(food.unit, amount, food.pieceName)} last time`
    : food.unit === 'g'
      ? `Per 100 g · ${formatKcal(food.kcal)} kcal`
      : `Per ${pieceLabel(food.pieceName, 1)} · ${formatKcal(food.kcal)} kcal`
  return { amount, detail, kcal: macrosFor(food, food.unit, amount).kcal }
}

function mealKcal(meal: Meal, foods: Food[]) {
  return mealFoods(meal, foods)
    .map(({ food, amount }) => macrosFor(food, food.unit, amount))
    .reduce(addMacros, ZERO).kcal
}

export function Search() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const day = dayFromParams(params)
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<OpenSheet | null>(null)
  const [logDismissed, setLogDismissed] = useState(false)
  const [linking, setLinking] = useState<string | null>(null)
  const [scanning, setScanning] = useState(params.get('scan') === '1')
  const [lookup, setLookup] = useState<Lookup | null>(null)

  const foods = useFoods()
  const meals = useMeals()
  const saveFood = useSaveFood()
  const recent = useRecentEntries()
  const foodList = useMemo(() => foods.data ?? [], [foods.data])
  const mealList = useMemo(() => meals.data ?? [], [meals.data])
  const recentList = useMemo(() => recent.data ?? [], [recent.data])
  const logged = useMemo(
    () => new Set(recentList.filter((e) => e.kind === 'food').map((e) => e.items[0]?.foodId ?? '')),
    [recentList],
  )

  const openFood = (food: Food) => setChosen({ kind: 'food', item: toEntryItem(food, lastAmount(recentList, food)) })
  const openMeal = (meal: Meal) =>
    setChosen({
      kind: 'meal',
      meal,
      items: mealFoods(meal, foodList).map(({ food, amount }) => toEntryItem(food, amount)),
    })

  // Picking a shop food puts it in your library first, so it can be logged and stocked like any other.
  const addShopFood = (draft: FoodDraft) => {
    if (saveFood.isPending) return
    saveFood.mutate(draft, { onSuccess: openFood })
  }

  // Coming back from New food with ?log=<id>: that food's sheet opens straight away.
  const logFood = params.get('log') && !logDismissed && !recent.isPending
    ? foodList.find((f) => f.id === params.get('log'))
    : undefined
  const sheet: OpenSheet | null =
    chosen ?? (logFood ? { kind: 'food', item: toEntryItem(logFood, lastAmount(recentList, logFood)) } : null)
  const closeSheet = () => {
    setChosen(null)
    setLogDismissed(true)
  }

  const openNewFood = (prefill: FoodPrefill) =>
    navigate(newFoodPath(day, ''), { state: { prefill }, viewTransition: true })

  const lookUp = (barcode: string) => {
    setLookup({ barcode, status: 'loading' })
    lookupBarcode(barcode)
      .then((result) => {
        setLookup(null)
        openNewFood(
          result.found
            ? { barcode, found: true, name: result.name, per100g: result.per100g, pack: result.pack }
            : { barcode, found: false },
        )
      })
      .catch(() => setLookup({ barcode, status: 'error' }))
  }

  // A barcode you've saved before goes straight to the amount sheet. A new one asks
  // which item it is first, so other brands of rice count as Rice; or it's looked up.
  const onScanned = (barcode: string) => {
    setScanning(false)
    const saved = findByBarcode(foodList, barcode)
    if (saved) openFood(saved)
    else if (foodList.length > 0) setLinking(barcode)
    else lookUp(barcode)
  }

  const results: LibraryItem[] = query.trim()
    ? searchLibrary(query, foodList, mealList)
    : mostLogged(recentList, foodList, mealList)
  const shopResults = searchShopFoods(query, foodList)
  const done = () => navigate(todayPath(day), { viewTransition: true })
  const loading = foods.isPending || meals.isPending
  const newFoodLink = newFoodPath(day, query.trim())

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <h1 className="sr-only">Search foods and meals</h1>
      <div className="flex items-center gap-3 px-5 py-4">
        <div className="flex h-[52px] min-w-0 flex-1 items-center gap-2.5 rounded-full border-2 border-brand bg-card pr-0.5 pl-4">
          <Icon name="search" />
          <input
            type="search"
            autoFocus
            enterKeyHint="search"
            aria-label="Search your foods and meals"
            placeholder="Search foods and meals"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          <RoundButton label="Scan a barcode" icon="barcode" tone="plain" onClick={() => setScanning(true)} />
        </div>
        <Link to={todayPath(day)} viewTransition className="py-3 text-[15px] font-medium">
          Cancel
        </Link>
      </div>

      <section className="px-5">
        {lookup && (
          <div role="status" className="mb-3 animate-fade-in rounded-[20px] bg-card px-4 py-3.5">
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
                  <button
                    type="button"
                    onClick={() => openNewFood({ barcode: lookup.barcode, found: false })}
                    className="h-11 text-[15px] font-medium"
                  >
                    Type it in myself
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {(results.length > 0 || shopResults.length === 0) && (
          <h2 className="mt-1 mb-2 text-[13px] font-medium text-muted">
            {query.trim() ? 'Foods and meals' : 'Most logged'}
          </h2>
        )}

        {foods.isError || meals.isError ? (
          <p className="rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
            Couldn’t load your library. Check your connection and try again.
          </p>
        ) : loading ? (
          <div className="h-40 rounded-[20px] bg-card" aria-label="Loading" />
        ) : results.length > 0 ? (
          <ul className="overflow-hidden rounded-[20px] bg-card">
            {results.map((result, index) => {
              if (result.kind === 'meal') {
                const count = result.meal.items.length
                return (
                  <ResultRow
                    index={index}
                    key={`meal-${result.meal.id}`}
                    title={result.meal.name}
                    isMeal
                    detail={count === 1 ? '1 item' : `${count} items`}
                    kcal={mealKcal(result.meal, foodList)}
                    onOpen={() => openMeal(result.meal)}
                  />
                )
              }
              const row = foodRow(result.food, recentList, logged)
              return (
                <ResultRow
                  index={index}
                  key={`food-${result.food.id}`}
                  title={result.food.name}
                  isMeal={false}
                  detail={row.detail}
                  kcal={row.kcal}
                  onOpen={() => openFood(result.food)}
                />
              )
            })}
          </ul>
        ) : shopResults.length > 0 ? null : (
          <p className="rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
            {query.trim() ? `Nothing called “${query.trim()}” yet.` : 'Your library is empty.'}
          </p>
        )}

        {!loading && !foods.isError && shopResults.length > 0 && (
          <>
            <h2 className={`mb-2 text-[13px] font-medium text-muted ${results.length > 0 ? 'mt-5' : 'mt-1'}`}>Ready to add</h2>
            {saveFood.isError && (
              <p role="alert" className="mb-2 rounded-[20px] bg-card px-4 py-3.5 text-[15px]">
                Couldn’t add that food. Check your connection and try again.
              </p>
            )}
            <ul className="overflow-hidden rounded-[20px] bg-card">
              {shopResults.map((food, index) => (
                <ResultRow
                  index={index}
                  key={food.name}
                  title={food.name}
                  isMeal={false}
                  detail={`Per 100 g · P ${food.protein} · C ${food.carbs} · F ${food.fat}`}
                  kcal={food.kcal}
                  onOpen={() => addShopFood(food)}
                />
              ))}
            </ul>
          </>
        )}

        <Link
          to={newFoodLink}
          viewTransition
          className="mt-3 flex h-14 items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-field text-[15px] font-medium"
        >
          <Icon name="plus" size={18} />
          {query.trim() ? `New food “${query.trim()}”` : 'New food'}
        </Link>
      </section>

      {scanning && <BarcodeScanner onDetected={onScanned} onClose={() => setScanning(false)} />}
      {linking && (
        <LinkBarcodeSheet
          barcode={linking}
          foods={foodList}
          onLinked={(food) => {
            setLinking(null)
            openFood(food)
          }}
          onNew={() => {
            const barcode = linking
            setLinking(null)
            lookUp(barcode)
          }}
          onClose={() => setLinking(null)}
        />
      )}
      {sheet?.kind === 'food' && (
        <LogFoodSheet item={sheet.item} day={day} onClose={closeSheet} onDone={done} />
      )}
      {sheet?.kind === 'meal' && (
        <LogMealSheet
          name={sheet.meal.name}
          mealId={sheet.meal.id}
          items={sheet.items}
          savedAmounts={sheet.items.map((item) => item.amount)}
          day={day}
          onClose={closeSheet}
          onDone={done}
        />
      )}
    </div>
  )
}
