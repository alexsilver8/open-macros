import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { repo } from '@/lib/data/repo'
import { addDays, dayRange, toDayKey, type DayKey } from '@/lib/dates'
import { takeFromStock } from '@/lib/stock'
import type { Entry, EntryDraft, FoodDraft, MealDraft, NewStockPacks, StockPack, Targets } from '@/lib/types'

/** How far back "most logged" and "last time" look. */
const RECENT_DAYS = 60

const keys = {
  targets: ['targets'] as const,
  foods: ['foods'] as const,
  meals: ['meals'] as const,
  entries: ['entries'] as const,
  day: (day: DayKey) => ['entries', 'day', day] as const,
  recent: ['entries', 'recent'] as const,
  stock: ['stock'] as const,
  scales: ['scales'] as const,
}

/**
 * Takes a saved entry's food out of stock, or works it out again after an edit.
 * Stock is a helper, so a problem here never stops the food being logged.
 */
async function takeEntryFromStock(entry: Entry): Promise<void> {
  try {
    const packs = await repo.getStock()
    const uses = takeFromStock(packs, entry.items, entry.id)
    const hadUses = packs.some((p) => p.uses.some((u) => u.entryId === entry.id))
    if (uses.length > 0 || hadUses) await repo.setEntryStockUses(entry.id, uses)
  } catch {
    // Logging still worked; the Stock screen can be fixed by hand.
  }
}

export function useTargets() {
  return useQuery({ queryKey: keys.targets, queryFn: () => repo.getTargets() })
}

export function useFoods() {
  return useQuery({ queryKey: keys.foods, queryFn: () => repo.getFoods() })
}

export function useMeals() {
  return useQuery({ queryKey: keys.meals, queryFn: () => repo.getMeals() })
}

export function useDayEntries(day: DayKey) {
  return useQuery({
    queryKey: keys.day(day),
    queryFn: () => {
      const { start, end } = dayRange(day)
      return repo.getEntries(start, end)
    },
  })
}

export function useRecentEntries() {
  return useQuery({
    queryKey: keys.recent,
    queryFn: () => {
      const today = toDayKey(new Date())
      return repo.getEntries(dayRange(addDays(today, -RECENT_DAYS)).start, dayRange(today).end)
    },
  })
}

export function useSaveTargets() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (targets: Targets) => repo.saveTargets(targets),
    onSuccess: (targets) => client.setQueryData(keys.targets, targets),
  })
}

export function useSaveFood() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (food: FoodDraft) => repo.saveFood(food),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.foods }),
  })
}

export function useDeleteFood() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repo.deleteFood(id),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.foods })
      client.invalidateQueries({ queryKey: keys.stock })
    },
  })
}

export function useSaveMeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (meal: MealDraft) => repo.saveMeal(meal),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.meals }),
  })
}

export function useDeleteMeal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repo.deleteMeal(id),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.meals })
      client.invalidateQueries({ queryKey: keys.entries })
    },
  })
}

export function useSaveEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (draft: EntryDraft) => {
      const entry = await repo.saveEntry(draft)
      await takeEntryFromStock(entry)
      return entry
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.entries })
      client.invalidateQueries({ queryKey: keys.stock })
    },
  })
}

export function useDeleteEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repo.deleteEntry(id),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.entries })
      client.invalidateQueries({ queryKey: keys.stock })
    },
  })
}

export function useStock() {
  return useQuery({ queryKey: keys.stock, queryFn: () => repo.getStock() })
}

function useStockMutation<T>(fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.stock }),
  })
}

export function useAddStock() {
  return useStockMutation((packs: NewStockPacks) => repo.addStock(packs))
}

export function useBinPack() {
  return useStockMutation((id: string) => repo.binPack(id))
}

export function useFixPack() {
  return useStockMutation(({ pack, left }: { pack: StockPack; left: number }) => repo.fixPack(pack, left))
}

export function useDeletePack() {
  return useStockMutation((id: string) => repo.deletePack(id))
}

export function useScales() {
  return useQuery({ queryKey: keys.scales, queryFn: () => repo.getScales() })
}

function useScaleMutation<T, R>(fn: (input: T) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.scales }),
  })
}

/** Resolves to the new scale's token, which is shown once. */
export function useConnectScale() {
  return useScaleMutation((name: string) => repo.connectScale(name))
}

export function useRemoveScale() {
  return useScaleMutation((id: string) => repo.removeScale(id))
}
