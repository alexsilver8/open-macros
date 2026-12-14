import type { Repo } from '@/lib/data/repo.types'
import { STARTER_FOODS, STARTER_MEALS, STARTER_TARGETS } from '@/lib/data/starter'
import { atTime, toDayKey } from '@/lib/dates'
import { mealFoods } from '@/lib/library'
import { toEntryItem } from '@/lib/macros'
import type { Entry, Food, Meal, Targets } from '@/lib/types'

interface DemoState {
  targets: Targets
  foods: Food[]
  meals: Meal[]
  entries: Entry[]
}

const STORAGE_KEY = 'open-macros-demo'

function newId(): string {
  return crypto.randomUUID()
}

/** A demo day so the Today screen isn't empty the first time you open it. */
function sampleEntries(): Entry[] {
  const today = toDayKey(new Date())
  const [egg, rice, broccoli, chicken] = STARTER_FOODS
  const breakfast = STARTER_MEALS[0]
  return [
    {
      id: newId(),
      eatenAt: atTime(today, '08:10'),
      name: breakfast.name,
      kind: 'meal',
      mealId: breakfast.id,
      items: mealFoods(breakfast, STARTER_FOODS).map(({ food, amount }) => toEntryItem(food, amount)),
    },
    {
      id: newId(),
      eatenAt: atTime(today, '13:05'),
      name: chicken.name,
      kind: 'food',
      mealId: null,
      items: [toEntryItem(chicken, 200)],
    },
    {
      id: newId(),
      eatenAt: atTime(today, '13:05'),
      name: rice.name,
      kind: 'food',
      mealId: null,
      items: [toEntryItem(rice, 250)],
    },
    {
      id: newId(),
      eatenAt: atTime(today, '13:05'),
      name: broccoli.name,
      kind: 'food',
      mealId: null,
      items: [toEntryItem(broccoli, 100)],
    },
    {
      id: newId(),
      eatenAt: atTime(today, '16:30'),
      name: egg.name,
      kind: 'food',
      mealId: null,
      items: [toEntryItem(egg, 2)],
    },
  ]
}

function load(): DemoState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return JSON.parse(saved) as DemoState
  } catch {
    // Storage can be missing or blocked; start fresh.
  }
  return {
    targets: STARTER_TARGETS,
    foods: STARTER_FOODS,
    meals: STARTER_MEALS,
    entries: sampleEntries(),
  }
}

export function memoryRepo(): Repo {
  let state = load()

  function save(next: DemoState) {
    state = next
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Keep going in memory if storage is full or blocked.
    }
  }

  const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name)

  return {
    async getTargets() {
      return state.targets
    },
    async saveTargets(targets) {
      save({ ...state, targets })
      return targets
    },

    async getFoods() {
      return [...state.foods].sort(byName)
    },
    async saveFood(draft) {
      const food: Food = { ...draft, id: draft.id ?? newId(), name: draft.name.trim() }
      if (food.barcode && state.foods.some((f) => f.barcode === food.barcode && f.id !== food.id)) {
        throw new Error('duplicate key value violates unique constraint "foods_user_barcode_idx"')
      }
      save({ ...state, foods: [...state.foods.filter((f) => f.id !== food.id), food] })
      return food
    },
    async deleteFood(id) {
      save({ ...state, foods: state.foods.filter((f) => f.id !== id) })
    },

    async getMeals() {
      return [...state.meals].sort(byName)
    },
    async saveMeal(draft) {
      const meal: Meal = { ...draft, id: draft.id ?? newId(), name: draft.name.trim() }
      save({ ...state, meals: [...state.meals.filter((m) => m.id !== meal.id), meal] })
      return meal
    },
    async deleteMeal(id) {
      save({
        ...state,
        meals: state.meals.filter((m) => m.id !== id),
        entries: state.entries.map((e) => (e.mealId === id ? { ...e, mealId: null } : e)),
      })
    },

    async getEntries(start, end) {
      return state.entries
        .filter((e) => {
          const t = new Date(e.eatenAt).getTime()
          return t >= start.getTime() && t < end.getTime()
        })
        .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
    },
    async saveEntry(draft) {
      const entry: Entry = { ...draft, id: draft.id ?? newId() }
      save({ ...state, entries: [...state.entries.filter((e) => e.id !== entry.id), entry] })
      return entry
    },
    async deleteEntry(id) {
      save({ ...state, entries: state.entries.filter((e) => e.id !== id) })
    },
  }
}
