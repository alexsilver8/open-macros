import type { Entry, EntryDraft, Food, FoodDraft, Meal, MealDraft, Targets } from '@/lib/types'

/** Everything the app reads and writes. Supabase in real use, the browser's storage in demo mode. */
export interface Repo {
  getTargets(): Promise<Targets>
  saveTargets(targets: Targets): Promise<Targets>

  getFoods(): Promise<Food[]>
  saveFood(food: FoodDraft): Promise<Food>
  deleteFood(id: string): Promise<void>

  getMeals(): Promise<Meal[]>
  saveMeal(meal: MealDraft): Promise<Meal>
  deleteMeal(id: string): Promise<void>

  /** Entries eaten from `start` up to (not including) `end`, oldest first. */
  getEntries(start: Date, end: Date): Promise<Entry[]>
  saveEntry(entry: EntryDraft): Promise<Entry>
  deleteEntry(id: string): Promise<void>
}

export interface Account {
  email: string
}
