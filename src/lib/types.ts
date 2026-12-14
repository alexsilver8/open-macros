/** Calories and the three macros, in kcal and grams. */
export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

/** `g` foods store their values per 100 g, `piece` foods per piece. */
export type Unit = 'g' | 'piece'

/** A food in your library, with the numbers from its label. */
export interface Food extends Macros {
  id: string
  name: string
  unit: Unit
  /** What one piece is called, such as "scoop". Only used when `unit` is `piece`. */
  pieceName: string | null
  /** The product's barcode, normalised by `normalizeBarcode`, when it came from a scan. */
  barcode: string | null
}

export type FoodDraft = Omit<Food, 'id'> & { id?: string }

/** One food in a saved meal and how much of it the meal has. */
export interface MealItem {
  foodId: string
  amount: number
}

export interface Meal {
  id: string
  name: string
  items: MealItem[]
}

export type MealDraft = Omit<Meal, 'id'> & { id?: string }

/**
 * A food as it was when it was logged. Entries keep their own copy of the
 * numbers, so editing or deleting a food never changes your history.
 */
export interface EntryItem {
  foodId: string | null
  name: string
  unit: Unit
  pieceName: string | null
  amount: number
  /** The food's values per 100 g or per piece, at the time it was logged. */
  per: Macros
}

export interface Entry {
  id: string
  /** When it was eaten, as an ISO timestamp. */
  eatenAt: string
  name: string
  kind: 'food' | 'meal'
  mealId: string | null
  items: EntryItem[]
}

export type EntryDraft = Omit<Entry, 'id'> & { id?: string }

export type Targets = Macros
