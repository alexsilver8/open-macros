import { describe, expect, it } from 'vitest'
import { easeOut } from '@/lib/motion'

describe('easeOut', () => {
  it('starts at 0 and ends at 1', () => {
    expect(easeOut(0)).toBe(0)
    expect(easeOut(1)).toBe(1)
  })

  it('moves quickly at first, then settles', () => {
    expect(easeOut(0.5)).toBeGreaterThan(0.5)
    expect(easeOut(0.9) - easeOut(0.8)).toBeLessThan(easeOut(0.2) - easeOut(0.1))
  })
})
