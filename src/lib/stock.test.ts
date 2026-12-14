import { describe, expect, it } from 'vitest'
import { fixAmount, openPacks, packLeft } from '@/lib/stock'
import type { StockPack } from '@/lib/types'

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
