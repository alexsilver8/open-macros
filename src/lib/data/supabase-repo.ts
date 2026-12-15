import type { SupabaseClient } from '@supabase/supabase-js'
import type { Repo } from '@/lib/data/repo.types'
import { fixAmount } from '@/lib/stock'
import type { Entry, EntryItem, Food, Meal, MealItem, Scale, StockPack, Targets } from '@/lib/types'

interface FoodRow {
  id: string
  name: string
  unit: Food['unit']
  piece_name: string | null
  /** Missing until the v1.1 database update has run. */
  barcode?: string | null
  /** Missing until the v1.2 database update has run. */
  pack_size?: number | null
  keep_at_least?: number
  /** Missing until the v1.4 database update has run. */
  linked_barcodes?: string[] | null
  piece_grams?: number | null
  on_scale?: boolean
  kcal: number
  protein: number
  carbs: number
  fat: number
}

interface StockUseRow {
  id: string
  entry_id: string | null
  amount: number
}

interface StockPackRow {
  id: string
  food_id: string
  expires_on: string | null
  amount_start: number
  binned_at: string | null
  stock_uses: StockUseRow[] | null
}

interface ScaleRow {
  id: string
  name: string
  last_seen_at: string | null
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
const STOCK_COLUMNS = 'id, food_id, expires_on, amount_start, binned_at, stock_uses (id, entry_id, amount)'

/** Set once a food comes back with the stock columns, so saving works before the v1.2 update. */
let hasStockColumns = false
/** The same for the v1.4 columns: linked barcodes and grams per piece. */
let hasLinkColumns = false

function toFood(row: FoodRow): Food {
  if ('pack_size' in row) hasStockColumns = true
  if ('linked_barcodes' in row) hasLinkColumns = true
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    pieceName: row.piece_name,
    barcode: row.barcode ?? null,
    packSize: row.pack_size == null ? null : Number(row.pack_size),
    keepAtLeast: row.keep_at_least == null ? 1 : Number(row.keep_at_least),
    linkedBarcodes: row.linked_barcodes ?? [],
    pieceGrams: row.piece_grams == null ? null : Number(row.piece_grams),
    onScale: row.on_scale ?? false,
    kcal: Number(row.kcal),
    protein: Number(row.protein),
    carbs: Number(row.carbs),
    fat: Number(row.fat),
  }
}

function toStockPack(row: StockPackRow): StockPack {
  return {
    id: row.id,
    foodId: row.food_id,
    expiresOn: row.expires_on,
    amountStart: Number(row.amount_start),
    binnedAt: row.binned_at,
    uses: (row.stock_uses ?? []).map((u) => ({ id: u.id, entryId: u.entry_id, amount: Number(u.amount) })),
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
        ...(hasStockColumns || food.packSize !== null || food.keepAtLeast !== 1
          ? { pack_size: food.packSize, keep_at_least: food.keepAtLeast }
          : {}),
        ...(hasLinkColumns || food.linkedBarcodes.length > 0 || food.pieceGrams !== null || food.onScale
          ? {
              linked_barcodes: food.linkedBarcodes,
              piece_grams: food.unit === 'piece' ? food.pieceGrams : null,
              on_scale: food.onScale,
            }
          : {}),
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

    async getStock() {
      const rows = unwrap(
        await db.from('stock_packs').select(STOCK_COLUMNS).is('binned_at', null).returns<StockPackRow[]>(),
      )
      return rows.map(toStockPack)
    },

    async addStock({ foodId, expiresOn, amountEach, count }) {
      const rows = Array.from({ length: count }, () => ({
        food_id: foodId,
        expires_on: expiresOn,
        amount_start: amountEach,
      }))
      const added = unwrap(
        await db.from('stock_packs').insert(rows).select(STOCK_COLUMNS).returns<StockPackRow[]>(),
      )
      return added.map(toStockPack)
    },

    async binPack(id) {
      unwrap(await db.from('stock_packs').update({ binned_at: new Date().toISOString() }).eq('id', id))
    },

    async fixPack(pack, left) {
      const amount = fixAmount(pack, left)
      if (amount === 0) return
      unwrap(await db.from('stock_uses').insert({ pack_id: pack.id, entry_id: null, amount }))
    },

    async deletePack(id) {
      unwrap(await db.from('stock_packs').delete().eq('id', id))
    },

    async setEntryStockUses(entryId, uses) {
      unwrap(await db.from('stock_uses').delete().eq('entry_id', entryId))
      if (uses.length === 0) return
      unwrap(
        await db
          .from('stock_uses')
          .insert(uses.map((u) => ({ pack_id: u.packId, entry_id: entryId, amount: u.amount }))),
      )
    },

    async getScales() {
      const rows = unwrap(
        await db.from('scales').select('id, name, last_seen_at').order('created_at').returns<ScaleRow[]>(),
      )
      return rows.map((row): Scale => ({ id: row.id, name: row.name, lastSeenAt: row.last_seen_at }))
    },

    async connectScale(name) {
      return unwrap(await db.rpc('create_scale', { p_name: name })) as string
    },

    async removeScale(id) {
      unwrap(await db.from('scales').delete().eq('id', id))
    },
  }
}
