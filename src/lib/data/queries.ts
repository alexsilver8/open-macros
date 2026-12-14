import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { repo } from '@/lib/data/repo'
import { addDays, dayRange, toDayKey, type DayKey } from '@/lib/dates'
import type { EntryDraft, FoodDraft, MealDraft, Targets } from '@/lib/types'

/** How far back "most logged" and "last time" look. */
const RECENT_DAYS = 60

const keys = {
  targets: ['targets'] as const,
  foods: ['foods'] as const,
  meals: ['meals'] as const,
  entries: ['entries'] as const,
  day: (day: DayKey) => ['entries', 'day', day] as const,
  recent: ['entries', 'recent'] as const,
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
    onSuccess: () => client.invalidateQueries({ queryKey: keys.foods }),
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
    mutationFn: (entry: EntryDraft) => repo.saveEntry(entry),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.entries }),
  })
}

export function useDeleteEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repo.deleteEntry(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.entries }),
  })
}
