import type { Food, Meal } from '@/lib/types'

export interface MealFormBodyProps {
  meal: Meal
  foods: Food[]
}

export interface MealFormRow {
  food: Food
  amount: string
}
