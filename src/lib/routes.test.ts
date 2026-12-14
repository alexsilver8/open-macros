import { describe, expect, it } from 'vitest'
import { dayFromParams, newFoodPath, searchPath, todayPath } from '@/lib/routes'

const now = new Date(2026, 11, 14, 9, 0)

describe('routes', () => {
  it('leaves today out of addresses', () => {
    expect(todayPath('2026-12-14', now)).toBe('/')
    expect(searchPath('2026-12-14', {}, now)).toBe('/search')
  })

  it('keeps other days in the address', () => {
    expect(todayPath('2026-12-12', now)).toBe('/?day=2026-12-12')
    expect(searchPath('2026-12-12', { log: 'abc' }, now)).toBe('/search?day=2026-12-12&log=abc')
  })

  it('carries the search text into a new food', () => {
    expect(newFoodPath('2026-12-14', 'Skyr & berries', now)).toBe('/library/foods/new?log=1&name=Skyr+%26+berries')
  })

  it('reads the day back, falling back to today', () => {
    expect(dayFromParams(new URLSearchParams('day=2026-12-12'), now)).toBe('2026-12-12')
    expect(dayFromParams(new URLSearchParams('day=nonsense'), now)).toBe('2026-12-14')
    expect(dayFromParams(new URLSearchParams(''), now)).toBe('2026-12-14')
  })
})
