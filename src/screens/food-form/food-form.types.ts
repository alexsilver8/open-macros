import type { PackSize, Per100g } from '@/lib/off'
import type { Food } from '@/lib/types'

/** What a barcode scan fills in on a new food. */
export interface FoodPrefill {
  barcode: string
  /** False when Open Food Facts doesn't have the product. */
  found: boolean
  name?: string
  per100g?: Per100g
  pack?: PackSize
}

export interface FoodFormBodyProps {
  /** The food being edited, or undefined for a new one. */
  food?: Food
  prefill?: FoodPrefill
  initialName: string
  /** Where Back and Save go when this was opened from search to log a new food. */
  logDay: string | null
  /** Opened from Add stock: Save goes back there with this food picked. */
  forStock?: boolean
}

export interface FoodFormErrors {
  name?: string
  kcal?: string
  protein?: string
  carbs?: string
  fat?: string
  packSize?: string
  pieceGrams?: string
}
