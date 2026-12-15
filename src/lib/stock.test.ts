import { describe, expect, it } from 'vitest'
import { expiringSoon, expiryLabel, fixAmount, formatPacks, openPacks, packLeft, stockGroups, takeFromStock } from '@/lib/stock'
import type { Food, StockPack } from '@/lib/types'

function pack(id: string, expiresOn: string | null, amountStart = 500, used: number[] = []): StockPack {
  return {
    id,
    foodId: 'oats',
    expiresOn,
    amountStart,
    binnedAt: null,
    uses: used.map((amount, i) => ({ id: `${id}-${i}`, entryId: null, amount })),
  }
}

describe('packLeft', () => {
  it('takes every use off the starting amount', () => {
    expect(packLeft(pack('a', null, 500, [40, 60.5]))).toBe(399.5)
  })

  it('adds back negative uses from a manual fix', () => {
    expect(packLeft(pack('a', null, 500, [200, -50]))).toBe(350)
  })

  it('never goes below zero', () => {
    expect(packLeft(pack('a', null, 100, [150]))).toBe(0)
  })
})

describe('openPacks', () => {
  it('puts the soonest expiry first and packs with no date last', () => {
    const packs = [pack('none', null), pack('late', '2027-03-01'), pack('soon', '2026-12-20')]
    expect(openPacks(packs).map((p) => p.id)).toEqual(['soon', 'late', 'none'])
  })

  it('leaves out binned and used-up packs', () => {
    const binned = { ...pack('binned', '2026-12-20'), binnedAt: '2026-12-14T10:00:00Z' }
    const empty = pack('empty', '2026-12-21', 2, [2])
    expect(openPacks([binned, empty, pack('ok', '2026-12-22')]).map((p) => p.id)).toEqual(['ok'])
  })
})

describe('fixAmount', () => {
  it('records the difference between what is left and what you say is left', () => {
    expect(fixAmount(pack('a', null, 500, [100]), 300)).toBe(100)
    expect(fixAmount(pack('a', null, 500, [100]), 450)).toBe(-50)
  })

  it('treats a negative answer as empty', () => {
    expect(fixAmount(pack('a', null, 500), -5)).toBe(500)
  })
})

describe('takeFromStock', () => {
  it('takes from the pack that expires first, then the next', () => {
    const packs = [pack('late', '2026-12-30', 500), pack('soon', '2026-12-20', 100, [40])]
    expect(takeFromStock(packs, [{ foodId: 'oats', amount: 100 }])).toEqual([
      { packId: 'soon', amount: 60 },
      { packId: 'late', amount: 40 },
    ])
  })

  it('takes what is there when there is not enough', () => {
    expect(takeFromStock([pack('a', null, 50)], [{ foodId: 'oats', amount: 80 }])).toEqual([{ packId: 'a', amount: 50 }])
  })

  it('ignores foods with no stock and binned packs', () => {
    const binned = { ...pack('b', '2026-12-20'), binnedAt: '2026-12-14T10:00:00Z' }
    expect(takeFromStock([binned], [{ foodId: 'oats', amount: 10 }, { foodId: null, amount: 5 }])).toEqual([])
  })

  it('works an edited entry out again, ignoring its own earlier uses', () => {
    const p = { ...pack('a', null, 100), uses: [{ id: 'u', entryId: 'e1', amount: 100 }] }
    expect(takeFromStock([p], [{ foodId: 'oats', amount: 30 }], 'e1')).toEqual([{ packId: 'a', amount: 30 }])
  })
})

function food(over: Partial<Food> = {}): Food {
  return {
    id: 'oats',
    name: 'Oats',
    unit: 'g',
    pieceName: null,
    barcode: null,
    packSize: 500,
    keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false,
    kcal: 370,
    protein: 13,
    carbs: 60,
    fat: 7,
    ...over,
  }
}

describe('stockGroups', () => {
  it('adds up what is left and counts packs by pack size', () => {
    const [group] = stockGroups([pack('a', '2026-12-20', 500, [250]), pack('b', '2026-12-30', 500)], [food()])
    expect(group.left).toBe(750)
    expect(group.packsLeft).toBe(1.5)
    expect(group.nextExpiry).toBe('2026-12-20')
    expect(group.runningLow).toBe(false)
  })

  it('is running low under the keep-at-least number, including when used up', () => {
    const [group] = stockGroups([pack('a', null, 500, [500])], [food({ keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false })])
    expect(group.packs).toEqual([])
    expect(group.runningLow).toBe(true)
  })

  it('counts open packs when there is no pack size', () => {
    const [group] = stockGroups([pack('a', null, 6), pack('b', null, 6, [1])], [food({ packSize: null, keepAtLeast: 0, linkedBarcodes: [], pieceGrams: null, onScale: false })])
    expect(group.packsLeft).toBe(2)
    expect(group.runningLow).toBe(false)
  })

  it('leaves out foods that never had stock', () => {
    expect(stockGroups([], [food()])).toEqual([])
  })
})

describe('expiringSoon and expiryLabel', () => {
  const today = '2026-12-14'

  it('lists packs expiring within 3 days, including expired ones', () => {
    const packs = [pack('past', '2026-12-12'), pack('soon', '2026-12-17'), pack('later', '2026-12-18'), pack('none', null)]
    expect(expiringSoon(packs, [food()], today).map((x) => [x.pack.id, x.daysLeft])).toEqual([
      ['past', -2],
      ['soon', 3],
    ])
  })

  it('says when something expires in plain words', () => {
    expect(expiryLabel('2026-12-12', today)).toBe('Expired 2 days ago')
    expect(expiryLabel('2026-12-13', today)).toBe('Expired yesterday')
    expect(expiryLabel('2026-12-14', today)).toBe('Expires today')
    expect(expiryLabel('2026-12-15', today)).toBe('Expires tomorrow')
    expect(expiryLabel('2026-12-18', today)).toBe('Expires in 4 days')
    expect(expiryLabel(null, today)).toBe('No expiry date')
  })

  it('formats pack counts', () => {
    expect(formatPacks(1)).toBe('1 pack')
    expect(formatPacks(1.5)).toBe('1.5 packs')
  })
})
