import { describe, expect, it } from 'vitest'
import {
  dayTotals,
  entryMacros,
  formatAmount,
  formatGrams,
  kcalFromMacros,
  labelLooksOff,
  macrosFor,
  progress,
  remaining,
  toEntryItem,
} from '@/lib/macros'
import type { Entry, Food } from '@/lib/types'

const chicken: Food = {
  id: 'chicken',
  name: 'Chicken breast',
  unit: 'g',
  pieceName: null,
  barcode: null,
  packSize: null,
  keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false,
  kcal: 165,
  protein: 31,
  carbs: 0,
  fat: 3.6,
}

const egg: Food = {
  id: 'egg',
  name: 'Eggs',
  unit: 'piece',
  pieceName: 'egg',
  barcode: null,
  packSize: null,
  keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false,
  kcal: 72,
  protein: 6.3,
  carbs: 0.4,
  fat: 4.8,
}

function entry(items: Entry['items'], kind: Entry['kind'] = 'food'): Entry {
  return { id: 'e', eatenAt: '2026-12-14T12:00:00Z', name: 'x', kind, mealId: null, items }
}

describe('macrosFor', () => {
  it('scales gram foods from their per-100 g values', () => {
    expect(macrosFor(chicken, 'g', 200)).toEqual({ kcal: 330, protein: 62, carbs: 0, fat: 7.2 })
  })

  it('multiplies piece foods by the number of pieces', () => {
    const m = macrosFor(egg, 'piece', 3)
    expect(m.kcal).toBe(216)
    expect(m.protein).toBeCloseTo(18.9)
  })

  it('gives zero for a zero amount', () => {
    expect(macrosFor(chicken, 'g', 0)).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 })
  })
})

describe('totals', () => {
  it('adds up every food in a logged meal', () => {
    const meal = entry([toEntryItem(egg, 3), toEntryItem(chicken, 100)], 'meal')
    expect(entryMacros(meal).kcal).toBe(216 + 165)
  })

  it('adds up a whole day', () => {
    const day = [entry([toEntryItem(chicken, 200)]), entry([toEntryItem(egg, 2)])]
    expect(dayTotals(day).kcal).toBe(330 + 144)
  })

  it('is zero for an empty day', () => {
    expect(dayTotals([])).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 })
  })

  it('keeps the numbers an entry was logged with, even if the food changes later', () => {
    const logged = entry([toEntryItem(chicken, 100)])
    chicken.kcal = 999
    expect(entryMacros(logged).kcal).toBe(165)
    chicken.kcal = 165
  })
})

describe("what's left", () => {
  const targets = { kcal: 2800, protein: 180, carbs: 380, fat: 60 }

  it('subtracts what you ate from each target', () => {
    expect(remaining(targets, { kcal: 1650, protein: 120, carbs: 210, fat: 35 })).toEqual({
      kcal: 1150,
      protein: 60,
      carbs: 170,
      fat: 25,
    })
  })

  it('goes negative when you are over', () => {
    expect(remaining(targets, { kcal: 3000, protein: 200, carbs: 380, fat: 70 }).kcal).toBe(-200)
  })
})

describe('progress', () => {
  it('is the share of the target eaten', () => {
    expect(progress(1400, 2800)).toBe(0.5)
  })

  it('stops at a full ring when you go over', () => {
    expect(progress(3500, 2800)).toBe(1)
  })

  it('handles a target of zero', () => {
    expect(progress(0, 0)).toBe(0)
    expect(progress(10, 0)).toBe(1)
  })
})

describe('label check', () => {
  it('works out calories from the macros', () => {
    expect(kcalFromMacros({ protein: 180, carbs: 380, fat: 60 })).toBe(2780)
  })

  it('accepts labels that round a little', () => {
    expect(labelLooksOff({ kcal: 97, protein: 9, carbs: 4, fat: 5 })).toBe(false)
  })

  it('flags calories that are far from the macros', () => {
    expect(labelLooksOff({ kcal: 400, protein: 9, carbs: 4, fat: 5 })).toBe(true)
  })
})

describe('formatting', () => {
  it('keeps one decimal for small gram amounts', () => {
    expect(formatGrams(3.55)).toBe('3.6')
    expect(formatGrams(62.4)).toBe('62')
    expect(formatGrams(-0.01)).toBe('0')
  })

  it('names amounts by their unit', () => {
    expect(formatAmount('g', 200, null)).toBe('200 g')
    expect(formatAmount('piece', 1, null)).toBe('1 piece')
    expect(formatAmount('piece', 2, 'scoop')).toBe('2 scoops')
    expect(formatAmount('piece', 3, 'egg')).toBe('3 eggs')
    expect(formatAmount('piece', 2, 'glass')).toBe('2 glasses')
  })
})
