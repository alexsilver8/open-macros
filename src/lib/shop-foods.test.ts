import { describe, expect, it } from 'vitest'
import { isValidBarcode } from '@/lib/barcode'
import { labelLooksOff } from '@/lib/macros'
import { DUNNES_FOODS, searchShopFoods } from '@/lib/shop-foods'

const names = (query: string) => searchShopFoods(query, []).map((f) => f.name)

describe('searchShopFoods', () => {
  it('matches the words in any order', () => {
    expect(names('5% mince beef')).toEqual(['Dunnes Lean Beef Mince 5%'])
    expect(names('jasmine rice')).toEqual(['Dunnes Sticky Jasmine Rice, cooked'])
  })

  it('shows every food for the shop name, and none for an empty search', () => {
    expect(names('dunnes')).toHaveLength(DUNNES_FOODS.length)
    expect(names('  ')).toEqual([])
  })

  it('leaves out foods already in your library, by barcode or by name', () => {
    const [mince] = searchShopFoods('beef mince 5%', [])
    const saved = { ...mince!, id: 'mince' }
    expect(searchShopFoods('beef mince 5%', [{ ...saved, name: 'My mince' }])).toEqual([])
    expect(searchShopFoods('beef mince 5%', [{ ...saved, barcode: null }])).toEqual([])
    expect(
      searchShopFoods('beef mince 5%', [
        { ...saved, name: 'Mince', barcode: null, linkedBarcodes: [mince!.barcode!] },
      ]),
    ).toEqual([])
  })
})

describe('DUNNES_FOODS', () => {
  it('has valid barcodes and no repeats', () => {
    const barcodes = DUNNES_FOODS.flatMap((f) => (f.barcode ? [f.barcode] : []))
    expect(barcodes.filter((b) => !isValidBarcode(b))).toEqual([])
    expect(new Set(barcodes).size).toBe(barcodes.length)
    expect(new Set(DUNNES_FOODS.map((f) => f.name)).size).toBe(DUNNES_FOODS.length)
  })

  it('has calories that fit the macros, which catches typing mistakes', () => {
    expect(DUNNES_FOODS.filter(labelLooksOff).map((f) => f.name)).toEqual([])
  })
})
