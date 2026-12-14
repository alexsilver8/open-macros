import { isDayKey, toDayKey, type DayKey } from '@/lib/dates'

/** The day in a `?day=` search param, or today when it's missing or not a real date. */
export function dayFromParams(params: URLSearchParams, now = new Date()): DayKey {
  const day = params.get('day')
  return isDayKey(day) ? day : toDayKey(now)
}

/** A path with search params. Today's date is left out so everyday addresses stay clean. */
function withDay(path: string, day: DayKey, extra: Record<string, string>, now: Date): string {
  const params = new URLSearchParams()
  if (day !== toDayKey(now)) params.set('day', day)
  for (const [key, value] of Object.entries(extra)) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export function todayPath(day: DayKey, now = new Date()): string {
  return withDay('/', day, {}, now)
}

export function searchPath(day: DayKey, extra: Record<string, string> = {}, now = new Date()): string {
  return withDay('/search', day, extra, now)
}

export function newFoodPath(day: DayKey, name: string, now = new Date()): string {
  return withDay('/library/foods/new', day, name ? { log: '1', name } : { log: '1' }, now)
}

/** The Stock screen, with the Add stock sheet open for a food when `addFoodId` is set. */
export function stockPath(addFoodId?: string): string {
  return addFoodId ? `/stock?add=${encodeURIComponent(addFoodId)}` : '/stock'
}
