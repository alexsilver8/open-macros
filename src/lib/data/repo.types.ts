import type {
  Entry,
  EntryDraft,
  EntryStockUse,
  Food,
  FoodDraft,
  Meal,
  MealDraft,
  NewStockPacks,
  Scale,
  StockPack,
  Targets,
} from '@/lib/types'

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

  /** Every pack that hasn't been binned, with what was taken from it. */
  getStock(): Promise<StockPack[]>
  addStock(packs: NewStockPacks): Promise<StockPack[]>
  /** Takes a pack out of stock without logging it, such as when it went off. */
  binPack(id: string): Promise<void>
  /** Sets how much is really left in a pack. */
  fixPack(pack: StockPack, left: number): Promise<void>
  /** Removes a pack added by mistake, with its history. */
  deletePack(id: string): Promise<void>
  /** Replaces what a logged entry took from stock. Deleting the entry puts it all back. */
  setEntryStockUses(entryId: string, uses: EntryStockUse[]): Promise<void>

  /** Kitchen scales connected to your account. */
  getScales(): Promise<Scale[]>
  /** Connects a new scale and returns its token. The token is only ever shown this once. */
  connectScale(name: string): Promise<string>
  removeScale(id: string): Promise<void>
}

export interface Account {
  email: string
}
