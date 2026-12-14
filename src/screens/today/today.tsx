import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Field } from '@/components/field/field'
import { Icon } from '@/components/icon/icon'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { Ring } from '@/components/ring/ring'
import { RoundButton } from '@/components/round-button/round-button'
import { TopBar } from '@/components/top-bar/top-bar'
import { useDayEntries, useFoods, useSaveMeal, useStock, useTargets } from '@/lib/data/queries'
import { useCountUp } from '@/lib/motion'
import { addDays, dayTitle, daySubtitle, toDayKey, toTimeValue } from '@/lib/dates'
import { mealItemsFromEntries } from '@/lib/library'
import {
  dayTotals,
  entryMacros,
  formatAmount,
  formatGrams,
  formatKcal,
  progress,
  remaining,
} from '@/lib/macros'
import { dayFromParams, searchPath, todayPath } from '@/lib/routes'
import { expiringSoon, expiryLabel, stockGroups } from '@/lib/stock'
import { useNow } from '@/lib/use-now'
import type { Entry } from '@/lib/types'
import { LogFoodSheet } from '@/screens/log-food-sheet/log-food-sheet'
import { LogMealSheet } from '@/screens/log-meal-sheet/log-meal-sheet'
import type {
  CalorieCardProps,
  EntryRowProps,
  MacroCardProps,
  SaveMealPanelProps,
  SelectRowProps,
} from '@/screens/today/today.types'

function CalorieCard({ eaten, target }: CalorieCardProps) {
  const left = target - eaten.kcal
  const shownLeft = useCountUp(left)
  return (
    <section className="mx-5 mt-2 flex flex-col items-center rounded-3xl bg-card p-5">
      <Ring
        size={176}
        stroke={14}
        value={progress(eaten.kcal, target)}
        colorClass="text-brand"
        label={`${formatKcal(eaten.kcal)} of ${formatKcal(target)} kcal eaten`}
      >
        <span className="font-display text-[44px] leading-none font-semibold">
          {formatKcal(Math.abs(shownLeft))}
        </span>
        <span className="mt-1.5 text-[13px] text-muted">{left >= 0 ? 'kcal left' : 'kcal over'}</span>
      </Ring>
      <p className="mt-3 text-[13px] text-muted">
        {formatKcal(eaten.kcal)} eaten · {formatKcal(target)} goal
      </p>
    </section>
  )
}

/**
 * What's about to expire and how many things are running low, with a way into Stock.
 * Before you've added any stock it's a single quiet link.
 */
function StockCard({ today }: { today: string }) {
  const stock = useStock()
  const foods = useFoods()
  const packs = stock.data ?? []
  const foodList = foods.data ?? []
  // Packs of the same food with the same date show as one line, such as "Eggs ×2".
  const soon = expiringSoon(packs, foodList, today).reduce<{ key: string; name: string; expiresOn: string | null; count: number }[]>(
    (lines, { pack, food }) => {
      const key = `${food.id}-${pack.expiresOn}`
      const line = lines.find((l) => l.key === key)
      if (line) line.count += 1
      else lines.push({ key, name: food.name, expiresOn: pack.expiresOn, count: 1 })
      return lines
    },
    [],
  )
  const low = stockGroups(packs, foodList).filter((g) => g.runningLow).length
  const summary =
    packs.length === 0
      ? 'Scan what you buy to track it'
      : low > 0
        ? `${low} running low`
        : 'Everything’s stocked'

  return (
    <section className="mx-5 mt-3 overflow-hidden rounded-[20px] bg-card">
      {soon.length > 0 && (
        <div className="border-b border-line px-4 pt-3 pb-2">
          <h2 className="text-[13px] font-semibold text-danger">Expiring soon</h2>
          <ul className="mt-1">
            {soon.slice(0, 4).map((line) => (
              <li key={line.key} className="flex justify-between gap-3 py-1 text-[15px]">
                <span className="truncate">
                  {line.name}
                  {line.count > 1 && <span className="text-muted"> ×{line.count}</span>}
                </span>
                <span className="shrink-0 text-[13px] text-muted">{expiryLabel(line.expiresOn, today)}</span>
              </li>
            ))}
          </ul>
          {soon.length > 4 && <p className="pb-1 text-xs text-muted">and {soon.length - 4} more</p>}
        </div>
      )}
      <Link to="/stock" viewTransition className="flex items-center justify-between gap-3 px-4 py-3 active:bg-soft">
        <span className="flex items-center gap-2.5">
          <Icon name="box" />
          <span className="flex flex-col">
            <span className="text-[15px] font-medium">Stock</span>
            <span className={`text-xs ${low > 0 ? 'text-danger' : 'text-muted'}`}>{summary}</span>
          </span>
        </span>
        <Icon name="chevron-right" size={18} className="text-muted" />
      </Link>
    </section>
  )
}

function MacroCard({ label, left, eaten, target, colorClass }: MacroCardProps) {
  const over = left < 0
  const shownLeft = useCountUp(left)
  return (
    <div className="flex flex-col items-center rounded-[20px] bg-card px-2 py-3.5">
      <Ring
        size={64}
        stroke={7}
        value={progress(eaten, target)}
        colorClass={colorClass}
        label={`${formatGrams(eaten)} of ${formatGrams(target)} g ${label.toLowerCase()} eaten`}
      >
        <span className="text-sm font-semibold">{formatGrams(Math.abs(shownLeft))}g</span>
      </Ring>
      <span className="mt-1.5 text-xs text-muted">
        {label} {over ? 'over' : 'left'}
      </span>
    </div>
  )
}

function entryDetail(entry: Entry): string {
  const m = entryMacros(entry)
  const item = entry.items[0]
  const what =
    entry.kind === 'meal' || !item ? 'Meal' : formatAmount(item.unit, item.amount, item.pieceName)
  return `${toTimeValue(new Date(entry.eatenAt))} · ${what} · P ${formatGrams(m.protein)} C ${formatGrams(m.carbs)} F ${formatGrams(m.fat)}`
}

const stagger = (index: number) => ({ animationDelay: `${Math.min(index, 10) * 35}ms` })

function EntryRow({ entry, index, onOpen }: EntryRowProps) {
  return (
    <li className="animate-row-in border-b border-line last:border-0" style={stagger(index)}>
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-soft"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-medium">{entry.name}</span>
          <span className="truncate text-xs text-muted">{entryDetail(entry)}</span>
        </span>
        <span className="flex shrink-0 items-baseline gap-1">
          <span className="text-[15px] font-semibold">{formatKcal(entryMacros(entry).kcal)}</span>
          <span className="text-xs text-muted">kcal</span>
        </span>
      </button>
    </li>
  )
}

function SelectRow({ entry, index, selected, onToggle }: SelectRowProps) {
  return (
    <li className="animate-row-in border-b border-line last:border-0" style={stagger(index)}>
      <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(entry.id)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`flex size-6 shrink-0 items-center justify-center rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-brand ${selected ? 'bg-brand-fill text-white' : 'border-[1.5px] border-field'}`}
        >
          {selected && (
            <span className="animate-pop">
              <Icon name="check" size={16} />
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-medium">{entry.name}</span>
          <span className="truncate text-xs text-muted">{entryDetail(entry)}</span>
        </span>
        <span className="text-[15px] font-semibold">{formatKcal(entryMacros(entry).kcal)}</span>
      </label>
    </li>
  )
}

function SaveMealPanel({ entries, onCancel, onSaved }: SaveMealPanelProps) {
  const foods = useFoods()
  const save = useSaveMeal()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const items = mealItemsFromEntries(entries, foods.data ?? [])
  const kcal = dayTotals(entries).kcal

  const submit = () => {
    if (entries.length === 0) {
      setError('Tick at least one food')
      return
    }
    if (!name.trim()) {
      setError('Give the meal a name')
      return
    }
    if (items.length === 0) {
      setError('Those foods aren’t in your library any more, so they can’t be saved as a meal')
      return
    }
    save.mutate(
      { name, items },
      { onSuccess: onSaved, onError: () => setError('Couldn’t save. Check your connection and try again.') },
    )
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-20">
      <section className="mx-auto flex max-w-md flex-col gap-3 rounded-t-[28px] bg-card px-5 pt-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <Field label="Meal name" value={name} onChange={setName} placeholder="Chicken, rice and broccoli" />
        <p className="text-[13px] text-muted">
          {entries.length === 1 ? '1 entry' : `${entries.length} entries`} · {formatKcal(kcal)} kcal · saved at
          these amounts
        </p>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <PrimaryButton onClick={submit} busy={save.isPending}>
          Save as meal
        </PrimaryButton>
        <button type="button" onClick={onCancel} className="h-11 text-[15px] font-medium text-muted">
          Cancel
        </button>
      </section>
    </div>
  )
}

export function Today() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const now = useNow()
  const day = dayFromParams(params, now)
  const isToday = day === toDayKey(now)

  const targets = useTargets()
  const entries = useDayEntries(day)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const list = entries.data ?? []
  const eaten = dayTotals(list)
  const goal = targets.data
  const left = goal ? remaining(goal, eaten) : null

  const goToDay = (next: string) => {
    if (next > toDayKey(now)) return
    setSelecting(false)
    setSelected(new Set())
    navigate(todayPath(next, now), { replace: true, viewTransition: true })
  }

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div
      className="min-h-dvh pb-40"
      onTouchStart={(event) => {
        touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }
      }}
      onTouchEnd={(event) => {
        const start = touch.current
        touch.current = null
        if (!start || selecting || editing) return
        const dx = event.changedTouches[0].clientX - start.x
        const dy = event.changedTouches[0].clientY - start.y
        if (Math.abs(dx) > 70 && Math.abs(dy) < 50) goToDay(addDays(day, dx > 0 ? -1 : 1))
      }}
    >
      {selecting ? (
        <TopBar
          title="Select foods"
          subtitle={`${selected.size} selected`}
          left={
            <button
              type="button"
              onClick={() => {
                setSelecting(false)
                setSelected(new Set())
              }}
              className="h-11 text-[15px] font-medium"
            >
              Cancel
            </button>
          }
        />
      ) : (
        <TopBar
          title={dayTitle(day, now)}
          subtitle={daySubtitle(day, now)}
          left={<RoundButton label="Library" icon="library" to="/library" />}
          right={<RoundButton label="Settings" icon="sliders" to="/settings" />}
          beforeTitle={
            <RoundButton label="Previous day" icon="chevron-left" tone="plain" onClick={() => goToDay(addDays(day, -1))} />
          }
          afterTitle={
            <RoundButton
              label="Next day"
              icon="chevron-right"
              tone="plain"
              disabled={isToday}
              onClick={() => goToDay(addDays(day, 1))}
            />
          }
        />
      )}

      {!selecting && (
        <>
          <CalorieCard eaten={eaten} target={goal?.kcal ?? 0} />
          <section className="mx-5 mt-3 grid grid-cols-3 gap-2.5">
            <MacroCard label="Protein" left={left?.protein ?? 0} eaten={eaten.protein} target={goal?.protein ?? 0} colorClass="text-protein" />
            <MacroCard label="Carbs" left={left?.carbs ?? 0} eaten={eaten.carbs} target={goal?.carbs ?? 0} colorClass="text-carbs" />
            <MacroCard label="Fat" left={left?.fat ?? 0} eaten={eaten.fat} target={goal?.fat ?? 0} colorClass="text-fat" />
          </section>
          {isToday && <StockCard today={day} />}
        </>
      )}

      <section className="mx-5 mt-4">
        {!selecting && (
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">{isToday ? 'Today’s food' : 'Food'}</h2>
            {list.length > 0 && (
              <button type="button" onClick={() => setSelecting(true)} className="py-1 text-sm font-medium">
                Select
              </button>
            )}
          </div>
        )}
        {savedMessage && !selecting && (
          <p role="status" className="mb-2 text-[13px] text-brand">
            {savedMessage}
          </p>
        )}

        {entries.isError ? (
          <div className="flex flex-col items-center gap-3 rounded-[20px] bg-card px-4 py-6 text-center">
            <p className="text-[15px]">Couldn’t load this day.</p>
            <button type="button" onClick={() => entries.refetch()} className="text-[15px] font-semibold text-brand">
              Try again
            </button>
          </div>
        ) : entries.isPending ? (
          <div className="h-32 rounded-[20px] bg-card" aria-label="Loading" />
        ) : list.length === 0 ? (
          <div className="rounded-[20px] bg-card px-4 py-6 text-center">
            <p className="text-[15px] font-medium">Nothing logged {isToday ? 'yet' : 'this day'}</p>
            <p className="mt-1 text-[13px] text-muted">Search below to log a food or a saved meal.</p>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-[20px] bg-card">
            {list.map((entry, index) =>
              selecting ? (
                <SelectRow
                  key={entry.id}
                  entry={entry}
                  index={index}
                  selected={selected.has(entry.id)}
                  onToggle={toggle}
                />
              ) : (
                <EntryRow key={entry.id} entry={entry} index={index} onOpen={setEditing} />
              ),
            )}
          </ul>
        )}
      </section>

      {selecting ? (
        <SaveMealPanel
          entries={list.filter((e) => selected.has(e.id))}
          onCancel={() => {
            setSelecting(false)
            setSelected(new Set())
          }}
          onSaved={() => {
            setSelecting(false)
            setSelected(new Set())
            setSavedMessage('Meal saved. Find it in search or in Library.')
          }}
        />
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-10 bg-ground">
          <div className="mx-auto max-w-md px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)]">
            <div className="flex h-[52px] items-center rounded-full border border-field bg-card pr-1 pl-[18px]">
              <Link
                to={searchPath(day, {}, now)}
                viewTransition
                className="flex h-full flex-1 items-center gap-2.5 text-[15px] text-muted"
              >
                <Icon name="search" className="text-ink" />
                Search your foods and meals
              </Link>
              <RoundButton label="Scan a barcode" icon="barcode" tone="plain" to={searchPath(day, { scan: '1' }, now)} />
            </div>
          </div>
        </div>
      )}

      {editing &&
        (editing.kind === 'food' && editing.items[0] ? (
          <LogFoodSheet
            item={editing.items[0]}
            day={day}
            entry={editing}
            onClose={() => setEditing(null)}
            onDone={() => setEditing(null)}
          />
        ) : (
          <LogMealSheet
            name={editing.name}
            mealId={editing.mealId}
            items={editing.items}
            day={day}
            entry={editing}
            onClose={() => setEditing(null)}
            onDone={() => setEditing(null)}
          />
        ))}
    </div>
  )
}
