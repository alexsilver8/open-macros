import { describe, expect, it } from 'vitest'
import { isValidBarcode, normalizeBarcode } from '@/lib/barcode'

describe('isValidBarcode', () => {
  it('accepts real EAN-13, EAN-8 and UPC-A codes', () => {
    expect(isValidBarcode('5000159407236')).toBe(true)
    expect(isValidBarcode('96385074')).toBe(true)
    expect(isValidBarcode('036000291452')).toBe(true)
  })

  it('rejects a wrong check digit or length', () => {
    expect(isValidBarcode('5000159407237')).toBe(false)
    expect(isValidBarcode('12345')).toBe(false)
    expect(isValidBarcode('')).toBe(false)
  })

  it('ignores spaces people type', () => {
    expect(isValidBarcode('5 000159 407236')).toBe(true)
  })
})

describe('normalizeBarcode', () => {
  it('pads UPC-A to 13 digits so it matches the EAN form', () => {
    expect(normalizeBarcode('036000291452')).toBe('0036000291452')
    expect(normalizeBarcode('0036000291452')).toBe('0036000291452')
  })

  it('keeps digits only', () => {
    expect(normalizeBarcode(' 5000159 407236 ')).toBe('5000159407236')
  })
})
