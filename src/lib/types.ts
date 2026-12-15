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
  /** How much is in one pack, in grams or pieces. Null until you set it. */
  packSize: number | null
  /** How many packs you want at home before it counts as running low. */
  keepAtLeast: number
  /** More barcodes for the same item, such as other brands of rice. */
  linkedBarcodes: string[]
  /** What one piece weighs, so the kitchen scale can count pieces (about 60 g for an egg). */
  pieceGrams: number | null
  /** Shown in the list on the kitchen scale's screen, for loose food with no barcode. */
  onScale: boolean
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

/**
 * Something taken from a pack. `entryId` is set when it came from logging food,
 * and null for a manual fix, which can be negative to add some back.
 */
export interface StockUse {
  id: string
  entryId: string | null
  amount: number
}

/** One pack you bought, in the food's unit (grams or pieces). */
export interface StockPack {
  id: string
  foodId: string
  /** The expiry date as a day key (YYYY-MM-DD), or null when it has none. */
  expiresOn: string | null
  amountStart: number
  /** When it was binned, as an ISO timestamp. Binned packs aren't stock any more. */
  binnedAt: string | null
  uses: StockUse[]
}

export interface NewStockPacks {
  foodId: string
  expiresOn: string | null
  /** How much is in each pack. */
  amountEach: number
  /** How many packs to add. */
  count: number
}

/** An amount to take from one pack for a logged entry. */
export interface EntryStockUse {
  packId: string
  amount: number
}

/** A kitchen scale connected to your account. */
export interface Scale {
  id: string
  name: string
  /** When it last sent something, as an ISO timestamp. Null until it has. */
  lastSeenAt: string | null
}
