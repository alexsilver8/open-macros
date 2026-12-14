import type { SupabaseClient } from '@supabase/supabase-js'
import type { Repo } from '@/lib/data/repo.types'
import type { Entry, EntryItem, Food, Meal, MealItem, Targets } from '@/lib/types'

interface FoodRow {
  id: string
  name: string
  unit: Food['unit']
  piece_name: string | null
  /** Missing until the v1.1 database update has run. */
  barcode?: string | null
  kcal: number
  protein: number
  carbs: number
  fat: number
}

interface MealRow {
  id: string
  name: string
  items: MealItem[]
}

interface EntryRow {
  id: string
  eaten_at: string
  name: string
  kind: Entry['kind']
  meal_id: string | null
  items: EntryItem[]
}

// `*` rather than a column list, so foods still load before the barcode column exists.
const FOOD_COLUMNS = '*'
const MEAL_COLUMNS = 'id, name, items'
const ENTRY_COLUMNS = 'id, eaten_at, name, kind, meal_id, items'

function toFood(row: FoodRow): Food {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    pieceName: row.piece_name,
    barcode: row.barcode ?? null,
    kcal: Number(row.kcal),
    protein: Number(row.protein),
    carbs: Number(row.carbs),
    fat: Number(row.fat),
  }
}

function toMeal(row: MealRow): Meal {
  return { id: row.id, name: row.name, items: row.items ?? [] }
}

function toEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    eatenAt: row.eaten_at,
    name: row.name,
    kind: row.kind,
    mealId: row.meal_id,
    items: row.items ?? [],
  }
}

/** Throws the Supabase error so React Query can show it, or returns the data. */
function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

export function supabaseRepo(db: SupabaseClient): Repo {
  return {
    async getTargets() {
      const row = unwrap(
        await db.from('targets').select('kcal, protein, carbs, fat').maybeSingle<Targets>(),
      )
      if (row) {
        return {
          kcal: Number(row.kcal),
          protein: Number(row.protein),
          carbs: Number(row.carbs),
          fat: Number(row.fat),
        }
      }
      // A user made before the database setup ran has no row yet: create it with the defaults.
      const { data: auth } = await db.auth.getUser()
      const created = unwrap(
        await db
          .from('targets')
          .insert({ user_id: auth.user?.id })
          .select('kcal, protein, carbs, fat')
          .single<Targets>(),
      )
      return created
    },

    async saveTargets(targets) {
      const { data: auth } = await db.auth.getUser()
      unwrap(
        await db
          .from('targets')
          .upsert({ user_id: auth.user?.id, ...targets, updated_at: new Date().toISOString() }),
      )
      return targets
    },

    async getFoods() {
      const rows = unwrap(await db.from('foods').select(FOOD_COLUMNS).order('name').returns<FoodRow[]>())
      return rows.map(toFood)
    },

    async saveFood(food) {
      const row = {
        name: food.name.trim(),
        unit: food.unit,
        piece_name: food.unit === 'piece' ? food.pieceName?.trim() || null : null,
        kcal: food.kcal,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        updated_at: new Date().toISOString(),
        // Only sent when there is one, so saving works before the barcode column exists.
        ...(food.barcode ? { barcode: food.barcode } : {}),
      }
      const query = food.id
        ? db.from('foods').update(row).eq('id', food.id)
        : db.from('foods').insert(row)
      return toFood(unwrap(await query.select(FOOD_COLUMNS).single<FoodRow>()))
    },

    async deleteFood(id) {
      unwrap(await db.from('foods').delete().eq('id', id))
    },

    async getMeals() {
      const rows = unwrap(await db.from('meals').select(MEAL_COLUMNS).order('name').returns<MealRow[]>())
      return rows.map(toMeal)
    },

    async saveMeal(meal) {
      const row = { name: meal.name.trim(), items: meal.items, updated_at: new Date().toISOString() }
      const query = meal.id
        ? db.from('meals').update(row).eq('id', meal.id)
        : db.from('meals').insert(row)
      return toMeal(unwrap(await query.select(MEAL_COLUMNS).single<MealRow>()))
    },

    async deleteMeal(id) {
      unwrap(await db.from('meals').delete().eq('id', id))
    },

    async getEntries(start, end) {
      const rows = unwrap(
        await db
          .from('entries')
          .select(ENTRY_COLUMNS)
          .gte('eaten_at', start.toISOString())
          .lt('eaten_at', end.toISOString())
          .order('eaten_at')
          .limit(2000)
          .returns<EntryRow[]>(),
      )
      return rows.map(toEntry)
    },

    async saveEntry(entry) {
      const row = {
        eaten_at: entry.eatenAt,
        name: entry.name,
        kind: entry.kind,
        meal_id: entry.mealId,
        items: entry.items,
      }
      const query = entry.id
        ? db.from('entries').update(row).eq('id', entry.id)
        : db.from('entries').insert(row)
      return toEntry(unwrap(await query.select(ENTRY_COLUMNS).single<EntryRow>()))
    },

    async deleteEntry(id) {
      unwrap(await db.from('entries').delete().eq('id', id))
    },
  }
}
