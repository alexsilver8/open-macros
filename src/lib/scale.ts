// The kitchen scale: an ESP32 with a touchscreen, a load cell and a barcode scanner.
// Shared by the browser and the /api/scale function, so it imports nothing.

export type ScaleAction = 'use' | 'refill'

/** What the scale sends to /api/scale: a scanned barcode, or a food picked on its screen. */
export type ScaleEvent = { action: ScaleAction; grams: number } & (
  | { barcode: string; foodId?: undefined }
  | { foodId: string; barcode?: undefined }
)

/** What /api/scale answers. `message` is short enough for the scale's screen. */
export interface ScaleReply {
  ok: boolean
  message: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Checks a request body from the scale. Returns the event, or a short message saying what's wrong. */
export function parseScaleEvent(body: unknown): ScaleEvent | { error: string } {
  if (typeof body !== 'object' || body === null) return { error: 'Send JSON' }
  const { action, barcode, foodId, grams } = body as Record<string, unknown>
  if (action !== 'use' && action !== 'refill') return { error: 'Unknown action' }
  const n = typeof grams === 'string' ? Number(grams) : grams
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 5000) return { error: 'Weight looks wrong' }
  const rounded = Math.round(n)
  if (typeof foodId === 'string' && foodId) {
    if (!UUID.test(foodId)) return { error: 'Bad item' }
    return { action, foodId, grams: rounded }
  }
  if (typeof barcode !== 'string' || !/^\d{8,14}$/.test(barcode.replace(/\D/g, ''))) {
    return { error: 'Bad barcode' }
  }
  return { action, barcode: barcode.replace(/\D/g, ''), grams: rounded }
}

/** The scale adds a new item: one you named on its screen, maybe with a barcode you scanned. */
export interface ScaleAdd {
  action: 'add'
  name: string
  barcode?: string
  /** Counted in pieces, like eggs, with what one weighs. Grams when left out. */
  unit?: 'piece'
  pieceGrams?: number
}

/** The scale takes back an entry it logged ("Undo last entry"). */
export interface ScaleUndo {
  action: 'undo'
  entryId: string
}

/** The scale links a new barcode to an item you already have ("Which item is this?"). */
export interface ScaleLink {
  action: 'link'
  barcode: string
  foodId: string
}

const digits = (value: unknown) => (typeof value === 'string' ? value.replace(/\D/g, '') : '')
const isBarcode = (code: string) => /^\d{8,14}$/.test(code)

/** Checks an add or link request from the scale. */
export function parseScaleChange(body: unknown): ScaleAdd | ScaleLink | ScaleUndo | { error: string } {
  if (typeof body !== 'object' || body === null) return { error: 'Send JSON' }
  const { action, name, barcode, foodId, entryId, unit, pieceGrams } = body as Record<string, unknown>
  const code = digits(barcode)
  if (action === 'add') {
    const trimmed = typeof name === 'string' ? name.trim().slice(0, 80) : ''
    if (!trimmed) return { error: 'Type a name' }
    if (code && !isBarcode(code)) return { error: 'Bad barcode' }
    const add: ScaleAdd = { action, name: trimmed }
    if (code) add.barcode = code
    if (unit === 'piece') {
      add.unit = 'piece'
      if (typeof pieceGrams === 'number' && pieceGrams > 0 && pieceGrams < 5000) add.pieceGrams = pieceGrams
    }
    return add
  }
  if (action === 'undo') {
    if (typeof entryId !== 'string' || !UUID.test(entryId)) return { error: 'Bad entry' }
    return { action, entryId }
  }
  if (action === 'link') {
    if (!isBarcode(code)) return { error: 'Bad barcode' }
    if (typeof foodId !== 'string' || !UUID.test(foodId)) return { error: 'Bad item' }
    return { action, barcode: code, foodId }
  }
  return { error: 'Unknown action' }
}

/** The token from an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+([A-Za-z0-9]{16,128})$/.exec(header?.trim() ?? '')
  return match ? match[1] : null
}
