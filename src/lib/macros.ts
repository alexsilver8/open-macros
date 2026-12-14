import type { Entry, EntryItem, Food, Macros, Unit } from '@/lib/types'

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

/** How many of the food's base amounts are in `amount`: 100 g for grams, one for pieces. */
function factor(unit: Unit, amount: number): number {
  return unit === 'g' ? amount / 100 : amount
}

export function macrosFor(per: Macros, unit: Unit, amount: number): Macros {
  const f = factor(unit, amount)
  return {
    kcal: per.kcal * f,
    protein: per.protein * f,
    carbs: per.carbs * f,
    fat: per.fat * f,
  }
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
  }
}

export function itemMacros(item: EntryItem): Macros {
  return macrosFor(item.per, item.unit, item.amount)
}

export function entryMacros(entry: Pick<Entry, 'items'>): Macros {
  return entry.items.map(itemMacros).reduce(addMacros, ZERO)
}

export function dayTotals(entries: Pick<Entry, 'items'>[]): Macros {
  return entries.map(entryMacros).reduce(addMacros, ZERO)
}

/** What's left of each target. Negative means you've gone over. */
export function remaining(targets: Macros, eaten: Macros): Macros {
  return {
    kcal: targets.kcal - eaten.kcal,
    protein: targets.protein - eaten.protein,
    carbs: targets.carbs - eaten.carbs,
    fat: targets.fat - eaten.fat,
  }
}

/** How full a ring is, from 0 to 1. */
export function progress(eaten: number, target: number): number {
  if (target <= 0) return eaten > 0 ? 1 : 0
  return Math.min(1, Math.max(0, eaten / target))
}

/** Calories that protein, carbs and fat add up to (4, 4 and 9 kcal per gram). */
export function kcalFromMacros(m: Pick<Macros, 'protein' | 'carbs' | 'fat'>): number {
  return m.protein * 4 + m.carbs * 4 + m.fat * 9
}

/** True when the label's calories are more than 15% (and 15 kcal) away from what the macros add up to. */
export function labelLooksOff(m: Macros): boolean {
  const fromMacros = kcalFromMacros(m)
  const diff = Math.abs(fromMacros - m.kcal)
  return diff > 15 && diff > m.kcal * 0.15
}

export function toEntryItem(food: Food, amount: number): EntryItem {
  return {
    foodId: food.id,
    name: food.name,
    unit: food.unit,
    pieceName: food.pieceName,
    amount,
    per: { kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat },
  }
}

export function formatKcal(n: number): string {
  return Math.round(n).toLocaleString('en-IE')
}

/** Grams under 10 keep one decimal (3.5), the rest are whole (62). */
export function formatGrams(n: number): string {
  const rounded = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n)
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

export function pieceLabel(pieceName: string | null, amount: number): string {
  const name = pieceName?.trim() || 'piece'
  if (amount === 1) return name
  if (/(s|x|ch|sh)$/.test(name)) return `${name}es`
  return `${name}s`
}

export function formatAmount(unit: Unit, amount: number, pieceName: string | null): string {
  const n = Math.round(amount * 10) / 10
  return unit === 'g' ? `${n} g` : `${n} ${pieceLabel(pieceName, n)}`
}
