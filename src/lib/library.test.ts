import { describe, expect, it } from 'vitest'
import { toEntryItem } from '@/lib/macros'
import {
  findByBarcode,
  lastAmount,
  linkBarcode,
  mealFoods,
  mealItemsFromEntries,
  mostLogged,
  searchLibrary,
} from '@/lib/library'
import type { Entry, Food, Meal } from '@/lib/types'

function food(id: string, name: string, unit: Food['unit'] = 'g'): Food {
  return { id, name, unit, pieceName: null, barcode: null, packSize: null, keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false, kcal: 100, protein: 1, carbs: 1, fat: 1 }
}

const rice = food('rice', 'Rice, cooked')
const chicken = food('chicken', 'Chicken breast')
const egg = food('egg', 'Eggs', 'piece')
const creme = food('creme', 'Crème fraîche')
const foods = [rice, chicken, egg, creme]
const breakfast: Meal = {
  id: 'breakfast',
  name: 'Eggs, rice and veg',
  items: [
    { foodId: 'egg', amount: 3 },
    { foodId: 'rice', amount: 200 },
  ],
}

let n = 0
function logFood(f: Food, amount: number, eatenAt: string): Entry {
  n += 1
  return {
    id: `e${n}`,
    eatenAt,
    name: f.name,
    kind: 'food',
    mealId: null,
    items: [toEntryItem(f, amount)],
  }
}

function logMeal(meal: Meal, eatenAt: string): Entry {
  n += 1
  return {
    id: `e${n}`,
    eatenAt,
    name: meal.name,
    kind: 'meal',
    mealId: meal.id,
    items: mealFoods(meal, foods).map(({ food: f, amount }) => toEntryItem(f, amount)),
  }
}

describe('mostLogged', () => {
  it('puts what you log most first', () => {
    const entries = [
      logFood(chicken, 200, '2026-12-10T12:00:00Z'),
      logFood(chicken, 200, '2026-12-11T12:00:00Z'),
      logMeal(breakfast, '2026-12-12T08:00:00Z'),
    ]
    const names = mostLogged(entries, foods, [breakfast]).map((i) =>
      i.kind === 'food' ? i.food.name : i.meal.name,
    )
    expect(names.slice(0, 2)).toEqual(['Chicken breast', 'Eggs, rice and veg'])
  })

  it('breaks ties by what you logged most recently', () => {
    const entries = [
      logFood(rice, 100, '2026-12-10T12:00:00Z'),
      logFood(chicken, 100, '2026-12-12T12:00:00Z'),
    ]
    const first = mostLogged(entries, foods, [])[0]
    expect(first.kind === 'food' && first.food.id).toBe('chicken')
  })

  it('does not count the foods inside a logged meal on their own', () => {
    const entries = [logMeal(breakfast, '2026-12-12T08:00:00Z')]
    const first = mostLogged(entries, foods, [breakfast])[0]
    expect(first.kind).toBe('meal')
  })

  it('still lists everything when nothing has been logged', () => {
    expect(mostLogged([], foods, [breakfast])).toHaveLength(5)
  })
})

describe('searchLibrary', () => {
  it('finds foods and meals by part of the name', () => {
    const names = searchLibrary('rice', foods, [breakfast]).map((i) =>
      i.kind === 'food' ? i.food.name : i.meal.name,
    )
    expect(names).toEqual(['Rice, cooked', 'Eggs, rice and veg'])
  })

  it('ignores case and accents', () => {
    expect(searchLibrary('CREME', foods, [])).toHaveLength(1)
  })

  it('returns nothing for an empty search', () => {
    expect(searchLibrary('  ', foods, [breakfast])).toEqual([])
  })
})

describe('lastAmount', () => {
  it('uses the amount from the last time you logged the food', () => {
    const entries = [
      logFood(rice, 150, '2026-12-10T12:00:00Z'),
      logFood(rice, 250, '2026-12-12T12:00:00Z'),
      logFood(rice, 180, '2026-12-11T12:00:00Z'),
    ]
    expect(lastAmount(entries, rice)).toBe(250)
  })

  it('starts new foods at 100 g or one piece', () => {
    expect(lastAmount([], rice)).toBe(100)
    expect(lastAmount([], egg)).toBe(1)
  })

  it('ignores amounts inside logged meals', () => {
    expect(lastAmount([logMeal(breakfast, '2026-12-12T08:00:00Z')], rice)).toBe(100)
  })
})

describe('saving a meal from ticked entries', () => {
  it('adds a logged meal as its foods and merges repeats', () => {
    const entries = [logMeal(breakfast, '2026-12-12T08:00:00Z'), logFood(rice, 50, '2026-12-12T08:05:00Z')]
    expect(mealItemsFromEntries(entries, foods)).toEqual([
      { foodId: 'egg', amount: 3 },
      { foodId: 'rice', amount: 250 },
    ])
  })

  it('leaves out foods that were deleted', () => {
    const gone = food('gone', 'Old snack')
    expect(mealItemsFromEntries([logFood(gone, 30, '2026-12-12T10:00:00Z')], foods)).toEqual([])
  })

  it('skips deleted foods when a saved meal is used', () => {
    const meal: Meal = { id: 'm', name: 'm', items: [{ foodId: 'gone', amount: 1 }, { foodId: 'rice', amount: 100 }] }
    expect(mealFoods(meal, foods).map((i) => i.food.id)).toEqual(['rice'])
  })
})

describe('findByBarcode', () => {
  it('finds the saved food with that barcode', () => {
    const yogurt = { ...food('yogurt', 'Greek yogurt'), barcode: '5000159407236' }
    expect(findByBarcode([rice, yogurt], '5000159407236')?.id).toBe('yogurt')
    expect(findByBarcode([rice, yogurt], '0000000000000')).toBeUndefined()
  })

  it('finds a food through another brand linked to it', () => {
    const pasta = { ...food('pasta', 'Pasta'), barcode: '5000000000001', linkedBarcodes: ['8000000000002'] }
    expect(findByBarcode([rice, pasta], '8000000000002')?.id).toBe('pasta')
  })
})

describe('linkBarcode', () => {
  it('adds the barcode once', () => {
    const pasta = { ...food('pasta', 'Pasta'), barcode: '5000000000001' }
    const linked = linkBarcode(pasta, '8000000000002')
    expect(linked.linkedBarcodes).toEqual(['8000000000002'])
    expect(linkBarcode(linked, '8000000000002')).toBe(linked)
    expect(linkBarcode(pasta, '5000000000001')).toBe(pasta)
  })
})
