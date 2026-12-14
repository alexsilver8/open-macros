import { describe, expect, it } from 'vitest'
import { parseOffProduct } from '@/lib/off'

describe('parseOffProduct', () => {
  it('reads the name and per 100 g values', () => {
    const result = parseOffProduct('5000159407236', {
      status: 1,
      product: {
        product_name: 'Greek style yogurt',
        brands: 'Glenisk, Organic',
        nutriments: {
          'energy-kcal_100g': 97,
          proteins_100g: 9.04,
          carbohydrates_100g: '4',
          fat_100g: 5,
        },
      },
    })
    expect(result).toEqual({
      found: true,
      barcode: '5000159407236',
      name: 'Glenisk Greek style yogurt',
      per100g: { kcal: 97, protein: 9, carbs: 4, fat: 5 },
    })
  })

  it('works out kcal from kJ when that is all there is', () => {
    const result = parseOffProduct('1', { status: 1, product: { product_name: 'Oats', nutriments: { energy_100g: 1554 } } })
    expect(result.found && result.per100g.kcal).toBe(371)
  })

  it('does not repeat the brand when the name starts with it', () => {
    const result = parseOffProduct('1', { status: 1, product: { product_name: 'Glenisk yogurt', brands: 'Glenisk' } })
    expect(result.found && result.name).toBe('Glenisk yogurt')
  })

  it('leaves missing values empty for you to fill in', () => {
    const result = parseOffProduct('1', { status: 1, product: { product_name: 'Mystery bar', nutriments: { fat_100g: 12 } } })
    expect(result.found && result.per100g).toEqual({ kcal: null, protein: null, carbs: null, fat: 12 })
  })

  it('reports products the database does not have', () => {
    expect(parseOffProduct('123', { status: 0, status_verbose: 'product not found' })).toEqual({ found: false, barcode: '123' })
    expect(parseOffProduct('123', null)).toEqual({ found: false, barcode: '123' })
    expect(parseOffProduct('123', { status: 1, product: { nutriments: {} } })).toEqual({ found: false, barcode: '123' })
  })
})
