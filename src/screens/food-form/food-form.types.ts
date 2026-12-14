import type { Food } from '@/lib/types'

export interface FoodFormBodyProps {
  /** The food being edited, or undefined for a new one. */
  food?: Food
  initialName: string
  /** Where Back and Save go when this was opened from search to log a new food. */
  logDay: string | null
}

export interface FoodFormErrors {
  name?: string
  kcal?: string
  protein?: string
  carbs?: string
  fat?: string
}
