/** A number typed by hand, accepting a comma as the decimal point. Empty or invalid gives null. */
export function parseAmount(value: string): number | null {
  const cleaned = value.trim().replace(',', '.')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * The next amount up or down, snapped to the step, so 213 g goes up to 220
 * and down to 210. Never below zero.
 */
export function stepAmount(current: number, step: number, direction: 1 | -1): number {
  const eps = 1e-9
  const next =
    direction === 1
      ? Math.floor(current / step + eps) * step + step
      : Math.ceil(current / step - eps) * step - step
  return Math.max(0, Math.round(next * 10) / 10)
}

/** A number for an input: whole if it is whole, otherwise up to one decimal. */
export function toInputValue(n: number): string {
  return String(Math.round(n * 10) / 10)
}
