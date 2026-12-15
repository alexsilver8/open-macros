import type { Entry, Food, Meal } from '@/lib/types'

export type LibraryItem = { kind: 'food'; food: Food } | { kind: 'meal'; meal: Meal }

function itemName(item: LibraryItem): string {
  return item.kind === 'food' ? item.food.name : item.meal.name
}

function itemKey(kind: 'food' | 'meal', id: string): string {
  return `${kind}:${id}`
}

/** Case and accent insensitive, so "creme" finds "Crème fraîche". */
function normalise(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

function allItems(foods: Food[], meals: Meal[]): LibraryItem[] {
  return [
    ...meals.map((meal) => ({ kind: 'meal' as const, meal })),
    ...foods.map((food) => ({ kind: 'food' as const, food })),
  ]
}

/**
 * Your foods and meals, the ones you log most first. A meal counts when you
 * log it as a meal; a food counts when you log it on its own. Ties go to the
 * one you logged most recently, then to the name.
 */
export function mostLogged(entries: Entry[], foods: Food[], meals: Meal[]): LibraryItem[] {
  const counts = new Map<string, { count: number; last: number }>()
  for (const entry of entries) {
    const key =
      entry.kind === 'meal'
        ? entry.mealId && itemKey('meal', entry.mealId)
        : entry.items[0]?.foodId && itemKey('food', entry.items[0].foodId)
    if (!key) continue
    const t = new Date(entry.eatenAt).getTime()
    const seen = counts.get(key)
    counts.set(key, { count: (seen?.count ?? 0) + 1, last: Math.max(seen?.last ?? 0, t) })
  }

  const stats = (item: LibraryItem) =>
    counts.get(
      item.kind === 'food' ? itemKey('food', item.food.id) : itemKey('meal', item.meal.id),
    ) ?? { count: 0, last: 0 }

  return allItems(foods, meals).sort((a, b) => {
    const sa = stats(a)
    const sb = stats(b)
    if (sb.count !== sa.count) return sb.count - sa.count
    if (sb.last !== sa.last) return sb.last - sa.last
    return itemName(a).localeCompare(itemName(b))
  })
}

/** Foods and meals whose name contains the query. Names that start with it come first. */
export function searchLibrary(query: string, foods: Food[], meals: Meal[]): LibraryItem[] {
  const q = normalise(query)
  if (!q) return []
  return allItems(foods, meals)
    .filter((item) => normalise(itemName(item)).includes(q))
    .sort((a, b) => {
      const aStarts = normalise(itemName(a)).startsWith(q) ? 0 : 1
      const bStarts = normalise(itemName(b)).startsWith(q) ? 0 : 1
      if (aStarts !== bStarts) return aStarts - bStarts
      return itemName(a).localeCompare(itemName(b))
    })
}

/**
 * The amount you logged this food at last time, from entries where you
 * logged it on its own. Falls back to 100 g or 1 piece.
 */
export function lastAmount(entries: Entry[], food: Food): number {
  let best: { t: number; amount: number } | null = null
  for (const entry of entries) {
    if (entry.kind !== 'food') continue
    const item = entry.items[0]
    if (!item || item.foodId !== food.id || item.unit !== food.unit) continue
    const t = new Date(entry.eatenAt).getTime()
    if (!best || t > best.t) best = { t, amount: item.amount }
  }
  return best?.amount ?? (food.unit === 'g' ? 100 : 1)
}

/** The food in your library with this barcode, or with it linked as another brand. */
export function findByBarcode(foods: Food[], barcode: string): Food | undefined {
  return foods.find((food) => food.barcode === barcode || food.linkedBarcodes.includes(barcode))
}

/** The food with one more barcode linked to it, such as another brand of rice. */
export function linkBarcode(food: Food, barcode: string): Food {
  if (food.barcode === barcode || food.linkedBarcodes.includes(barcode)) return food
  return { ...food, linkedBarcodes: [...food.linkedBarcodes, barcode] }
}

/** Each saved meal item with its food, skipping foods that have since been deleted. */
export function mealFoods(meal: Meal, foods: Food[]): { food: Food; amount: number }[] {
  const byId = new Map(foods.map((f) => [f.id, f]))
  return meal.items.flatMap((item) => {
    const food = byId.get(item.foodId)
    return food ? [{ food, amount: item.amount }] : []
  })
}

/**
 * The foods to put in a new saved meal from the entries you ticked. A logged
 * meal adds each of its foods. Foods you've since deleted are left out, and a
 * food ticked twice is added up into one item.
 */
export function mealItemsFromEntries(entries: Entry[], foods: Food[]) {
  const known = new Set(foods.map((f) => f.id))
  const totals = new Map<string, number>()
  for (const entry of entries) {
    for (const item of entry.items) {
      if (!item.foodId || !known.has(item.foodId)) continue
      totals.set(item.foodId, (totals.get(item.foodId) ?? 0) + item.amount)
    }
  }
  return [...totals].map(([foodId, amount]) => ({ foodId, amount }))
}
