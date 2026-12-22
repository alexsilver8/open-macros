import { describe, expect, it } from 'vitest'
import { isValidBarcode } from '@/lib/barcode'
import { labelLooksOff } from '@/lib/macros'
import { SHOP_FOODS, searchShopFoods } from '@/lib/shop-foods'

const names = (query: string) => searchShopFoods(query, []).map((f) => f.name)

describe('searchShopFoods', () => {
  it('matches the words in any order', () => {
    expect(names('5% mince beef')).toEqual(['Dunnes Lean Beef Mince 5%'])
    expect(names('jasmine rice')).toEqual(['Dunnes Sticky Jasmine Rice, cooked'])
    expect(names('mutant mass')).toEqual(['Mutant Mass'])
  })

  it('shows every food for the shop name, and none for an empty search', () => {
    expect(names('dunnes')).toHaveLength(SHOP_FOODS.filter((f) => f.name.startsWith('Dunnes ')).length)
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

describe('SHOP_FOODS', () => {
  it('has valid barcodes and no repeats', () => {
    const barcodes = SHOP_FOODS.flatMap((f) => (f.barcode ? [f.barcode] : []))
    expect(barcodes.filter((b) => !isValidBarcode(b))).toEqual([])
    expect(new Set(barcodes).size).toBe(barcodes.length)
    expect(new Set(SHOP_FOODS.map((f) => f.name)).size).toBe(SHOP_FOODS.length)
  })

  it('has calories that fit the macros, which catches typing mistakes', () => {
    expect(SHOP_FOODS.filter(labelLooksOff).map((f) => f.name)).toEqual([])
  })
})
