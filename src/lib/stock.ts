import { fromDayKey, type DayKey } from '@/lib/dates'
import type { EntryStockUse, Food, StockPack } from '@/lib/types'

/** How much is left in a pack: what it started with, minus everything taken out. Never below 0. */
export function packLeft(pack: StockPack): number {
  const used = pack.uses.reduce((sum, use) => sum + use.amount, 0)
  return Math.max(0, Math.round((pack.amountStart - used) * 10) / 10)
}

/** Packs that are still stock: not binned and not used up. Soonest expiry first, packs with no date last. */
export function openPacks(packs: StockPack[]): StockPack[] {
  return packs
    .filter((pack) => pack.binnedAt === null && packLeft(pack) > 0)
    .sort(byExpiry)
}

/** The amount to record so a pack ends up with `left` in it. Positive takes some out, negative adds some back. */
export function fixAmount(pack: StockPack, left: number): number {
  return Math.round((packLeft(pack) - Math.max(0, left)) * 10) / 10
}

/** Rounds to one decimal place, so grams don't pick up floating-point dust. */
const tidy = (n: number) => Math.round(n * 10) / 10

/**
 * What a logged entry takes from stock: each food's amount, from the pack that
 * expires first. The entry's own earlier uses are ignored, so editing an entry
 * works it out again from scratch. Foods with too little stock take what's there.
 */
export function takeFromStock(
  packs: StockPack[],
  items: { foodId: string | null; amount: number }[],
  entryId?: string,
): EntryStockUse[] {
  const left = new Map(
    packs.map((pack) => [pack.id, packLeft({ ...pack, uses: pack.uses.filter((u) => !entryId || u.entryId !== entryId) })]),
  )
  const uses: EntryStockUse[] = []
  for (const item of items) {
    if (!item.foodId || item.amount <= 0) continue
    let wanted = item.amount
    const candidates = packs
      .filter((p) => p.foodId === item.foodId && p.binnedAt === null && (left.get(p.id) ?? 0) > 0)
      .sort(byExpiry)
    for (const pack of candidates) {
      if (wanted <= 0) break
      const take = tidy(Math.min(wanted, left.get(pack.id) ?? 0))
      if (take <= 0) continue
      left.set(pack.id, tidy((left.get(pack.id) ?? 0) - take))
      uses.push({ packId: pack.id, amount: take })
      wanted = tidy(wanted - take)
    }
  }
  return uses
}

function byExpiry(a: StockPack, b: StockPack): number {
  if (a.expiresOn === b.expiresOn) return 0
  if (a.expiresOn === null) return 1
  if (b.expiresOn === null) return -1
  return a.expiresOn.localeCompare(b.expiresOn)
}

/** One food's stock, as the Stock screen shows it. */
export interface StockGroup {
  food: Food
  /** Packs with something left, soonest expiry first. */
  packs: StockPack[]
  /** Total left, in grams or pieces. */
  left: number
  /** Packs left: total over the pack size when there is one, otherwise the number of open packs. */
  packsLeft: number
  nextExpiry: string | null
  runningLow: boolean
}

/** Every food that has stock, or had some that's now used up. Soonest expiry first, then by name. */
export function stockGroups(packs: StockPack[], foods: Food[]): StockGroup[] {
  const groups: StockGroup[] = []
  for (const food of foods) {
    const mine = packs.filter((p) => p.foodId === food.id && p.binnedAt === null)
    if (mine.length === 0) continue
    const open = openPacks(mine)
    const left = tidy(open.reduce((sum, p) => sum + packLeft(p), 0))
    const packsLeft = food.packSize ? tidy(left / food.packSize) : open.length
    groups.push({
      food,
      packs: open,
      left,
      packsLeft,
      nextExpiry: open.find((p) => p.expiresOn !== null)?.expiresOn ?? null,
      runningLow: food.keepAtLeast > 0 && packsLeft < food.keepAtLeast,
    })
  }
  return groups.sort((a, b) => {
    if (a.nextExpiry !== b.nextExpiry) {
      if (a.nextExpiry === null) return 1
      if (b.nextExpiry === null) return -1
      return a.nextExpiry.localeCompare(b.nextExpiry)
    }
    return a.food.name.localeCompare(b.food.name)
  })
}

/** Whole days from `today` to `day`. Negative when it's already past. */
export function daysUntil(day: DayKey, today: DayKey): number {
  return Math.round((fromDayKey(day).getTime() - fromDayKey(today).getTime()) / 86_400_000)
}

/** Open packs that expire within `days` days, or already have. Soonest first. */
export function expiringSoon(packs: StockPack[], foods: Food[], today: DayKey, days = 3) {
  return openPacks(packs)
    .filter((p) => p.expiresOn !== null && daysUntil(p.expiresOn, today) <= days)
    .flatMap((pack) => {
      const food = foods.find((f) => f.id === pack.foodId)
      return food ? [{ pack, food, daysLeft: daysUntil(pack.expiresOn as string, today) }] : []
    })
}

/** "Expires tomorrow", "Expired 2 days ago", "Expires Thu 18 Dec". */
export function expiryLabel(expiresOn: string | null, today: DayKey): string {
  if (expiresOn === null) return 'No expiry date'
  const days = daysUntil(expiresOn, today)
  if (days < -1) return `Expired ${-days} days ago`
  if (days === -1) return 'Expired yesterday'
  if (days === 0) return 'Expires today'
  if (days === 1) return 'Expires tomorrow'
  if (days < 7) return `Expires in ${days} days`
  const date = fromDayKey(expiresOn)
  return `Expires ${date.toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })}`
}

/** "2 packs", "1.5 packs", or "3 packs" when there's no pack size. */
export function formatPacks(n: number): string {
  const shown = Number.isInteger(n) ? String(n) : n.toFixed(1)
  return `${shown} ${n === 1 ? 'pack' : 'packs'}`
}
