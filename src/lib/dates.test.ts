import { describe, expect, it } from 'vitest'
import {
  addDays,
  atTime,
  dayRange,
  daySubtitle,
  dayTitle,
  defaultTime,
  isDayKey,
  isOnDay,
  toDayKey,
} from '@/lib/dates'

// vite.config.ts runs these tests in Europe/Dublin.

describe('days reset at midnight', () => {
  it('starts and ends a day at local midnight', () => {
    const { start, end } = dayRange('2026-12-14')
    expect(start.getHours()).toBe(0)
    expect(toDayKey(start)).toBe('2026-12-14')
    expect(toDayKey(end)).toBe('2026-12-15')
    expect(end.getHours()).toBe(0)
  })

  it('counts 23:59 as the same day and 00:00 as the next', () => {
    expect(isOnDay(atTime('2026-12-14', '23:59'), '2026-12-14')).toBe(true)
    expect(isOnDay(atTime('2026-12-15', '00:00'), '2026-12-14')).toBe(false)
    expect(isOnDay(atTime('2026-12-15', '00:00'), '2026-12-15')).toBe(true)
  })

  it('keeps the whole day when the clocks go back', () => {
    const { start, end } = dayRange('2026-10-25')
    expect(end.getTime() - start.getTime()).toBe(25 * 60 * 60 * 1000)
  })

  it('keeps the whole day when the clocks go forward', () => {
    const { start, end } = dayRange('2026-03-29')
    expect(end.getTime() - start.getTime()).toBe(23 * 60 * 60 * 1000)
  })
})

describe('day keys', () => {
  it('moves across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('rejects dates that do not exist', () => {
    expect(isDayKey('2026-02-30')).toBe(false)
    expect(isDayKey('14-12-2026')).toBe(false)
    expect(isDayKey('2026-12-14')).toBe(true)
  })
})

describe('titles and times', () => {
  const now = new Date(2026, 11, 14, 18, 5)

  it('names today and yesterday', () => {
    expect(dayTitle('2026-12-14', now)).toBe('Today')
    expect(dayTitle('2026-12-13', now)).toBe('Yesterday')
    expect(dayTitle('2026-12-10', now)).toBe('Thursday')
  })

  it('gives the date under the title without repeating the weekday', () => {
    expect(daySubtitle('2026-12-14', now)).toBe('Mon, 14 Dec')
    expect(daySubtitle('2026-12-10', now)).toBe('10 Dec')
    expect(daySubtitle('2025-12-10', now)).toBe('10 Dec 2025')
  })

  it('defaults to now today and midday on other days', () => {
    expect(defaultTime('2026-12-14', now)).toBe('18:05')
    expect(defaultTime('2026-12-12', now)).toBe('12:00')
  })
})
