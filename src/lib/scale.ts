// The kitchen scale: an ESP32 with a load cell and a barcode scanner.
// Shared by the browser and the /api/scale function, so it imports nothing.

export type ScaleAction = 'use' | 'refill'

/** What the scale sends to /api/scale. */
export interface ScaleEvent {
  action: ScaleAction
  barcode: string
  /** Grams taken out for `use`, or what the pack weighed for `refill`. */
  grams: number
}

/** What /api/scale answers. `message` is short enough for the scale's small screen. */
export interface ScaleReply {
  ok: boolean
  message: string
}

/** Checks a request body from the scale. Returns the event, or a short message saying what's wrong. */
export function parseScaleEvent(body: unknown): ScaleEvent | { error: string } {
  if (typeof body !== 'object' || body === null) return { error: 'Send JSON' }
  const { action, barcode, grams } = body as Record<string, unknown>
  if (action !== 'use' && action !== 'refill') return { error: 'Unknown action' }
  if (typeof barcode !== 'string' || !/^\d{8,14}$/.test(barcode.replace(/\D/g, ''))) {
    return { error: 'Bad barcode' }
  }
  const n = typeof grams === 'string' ? Number(grams) : grams
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 5000) return { error: 'Weight looks wrong' }
  return { action, barcode: barcode.replace(/\D/g, ''), grams: Math.round(n) }
}

/** The token from an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+([A-Za-z0-9]{16,128})$/.exec(header?.trim() ?? '')
  return match ? match[1] : null
}
