import { describe, expect, it } from 'vitest'
import { parseAmount, stepAmount, toInputValue } from '@/lib/numbers'

describe('parseAmount', () => {
  it('reads whole and decimal numbers, with a comma too', () => {
    expect(parseAmount('200')).toBe(200)
    expect(parseAmount('2.5')).toBe(2.5)
    expect(parseAmount('2,5')).toBe(2.5)
  })

  it('rejects empty, negative and non-numbers', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('-3')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('stepAmount', () => {
  it('steps by the step size', () => {
    expect(stepAmount(200, 10, 1)).toBe(210)
    expect(stepAmount(3, 1, -1)).toBe(2)
  })

  it('snaps odd amounts to the step first', () => {
    expect(stepAmount(213, 10, 1)).toBe(220)
    expect(stepAmount(213, 10, -1)).toBe(210)
    expect(stepAmount(2.5, 1, 1)).toBe(3)
    expect(stepAmount(2.5, 1, -1)).toBe(2)
  })

  it('stops at zero', () => {
    expect(stepAmount(5, 10, -1)).toBe(0)
    expect(stepAmount(0, 1, -1)).toBe(0)
  })
})

describe('toInputValue', () => {
  it('drops needless decimals', () => {
    expect(toInputValue(200)).toBe('200')
    expect(toInputValue(3.55)).toBe('3.6')
  })
})
