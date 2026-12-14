/** A day as `YYYY-MM-DD` in your own time zone. Days run from midnight to midnight. */
export type DayKey = string

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function isDayKey(value: string | null | undefined): value is DayKey {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return toDayKey(fromDayKey(value)) === value
}

/** Local midnight at the start of the day. */
export function fromDayKey(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key: DayKey, days: number): DayKey {
  const date = fromDayKey(key)
  return toDayKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days))
}

/**
 * The start of the day and the start of the next one. Built from the calendar
 * date, not by adding 24 hours, so days with a clock change are still whole.
 */
export function dayRange(key: DayKey): { start: Date; end: Date } {
  return { start: fromDayKey(key), end: fromDayKey(addDays(key, 1)) }
}

export function isOnDay(iso: string, key: DayKey): boolean {
  const { start, end } = dayRange(key)
  const t = new Date(iso).getTime()
  return t >= start.getTime() && t < end.getTime()
}

/** `HH:MM` in your own time. */
export function toTimeValue(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** That clock time on that day, as an ISO timestamp. */
export function atTime(key: DayKey, time: string): string {
  const [h, min] = time.split(':').map(Number)
  const date = fromDayKey(key)
  date.setHours(Number.isFinite(h) ? h : 12, Number.isFinite(min) ? min : 0, 0, 0)
  return date.toISOString()
}

/** The time a new log defaults to: now for today, midday for any other day. */
export function defaultTime(key: DayKey, now: Date): string {
  return key === toDayKey(now) ? toTimeValue(now) : '12:00'
}

export function dayTitle(key: DayKey, now: Date): string {
  const today = toDayKey(now)
  if (key === today) return 'Today'
  if (key === addDays(today, -1)) return 'Yesterday'
  return fromDayKey(key).toLocaleDateString('en-IE', { weekday: 'long' })
}

/** Today and Yesterday get the full date; other days are already named by weekday. */
export function daySubtitle(key: DayKey, now: Date): string {
  const date = fromDayKey(key)
  const named = dayTitle(key, now) === 'Today' || dayTitle(key, now) === 'Yesterday'
  return date.toLocaleDateString('en-IE', {
    weekday: named ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  })
}
