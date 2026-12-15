// GET  /api/scale                  the items to show on the scale's screen
// GET  /api/scale?barcode=...      a name to suggest for a new barcode (Open Food Facts)
// GET  /api/scale?since=ISO-time   everything the screens show: targets, items, stock, entries
// POST /api/scale                  a Use or Refill, or adding an item or linking a barcode
// Called by the kitchen scale (firmware/pantry-scale). The scale sends its own
// token, made in Settings, and this passes the request on to the database,
// which checks the token. See docs/kitchen-scale.md.
import { OFF_FIELDS, parseOffProduct, type BarcodeLookup } from '../src/lib/off.js'
import { bearerToken, parseScaleChange, parseScaleEvent, type ScaleReply } from '../src/lib/scale.js'

const USER_AGENT = 'open-macros/1.4 (https://github.com/alexsilver8/open-macros)'

// Vercel gives functions the project's environment variables. Read through
// globalThis because this folder is type-checked with the browser's types.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

const reply = (body: ScaleReply, status = 200) => Response.json(body, { status })

/** Calls a database function and returns its JSON answer, or a reply saying what went wrong. */
async function rpc(name: string, args: Record<string, unknown>): Promise<Response> {
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return reply({ ok: false, message: 'Server not set up' }, 500)

  let response: Response
  try {
    response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
  } catch {
    return reply({ ok: false, message: 'Database offline' }, 502)
  }
  if (!response.ok) return reply({ ok: false, message: `Database error ${response.status}` }, 502)

  const result = (await response.json().catch(() => null)) as (ScaleReply & Record<string, unknown>) | null
  if (!result || (typeof result.message !== 'string' && result.ok !== true)) {
    return reply({ ok: false, message: 'Odd answer' }, 502)
  }
  return Response.json(result, { status: result.ok ? 200 : 422 })
}

/** Looks a barcode up in Open Food Facts. Never throws: an error counts as not found. */
async function lookUp(barcode: string): Promise<BarcodeLookup> {
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${OFF_FIELDS}`,
      { headers: { 'User-Agent': USER_AGENT } },
    )
    return parseOffProduct(barcode, await response.json().catch(() => null))
  } catch {
    return { found: false, barcode }
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const token = bearerToken(request.headers.get('Authorization'))
    if (!token) return reply({ ok: false, message: 'Scale not connected' }, 401)

    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams
      const since = params.get('since')
      if (since !== null) {
        if (Number.isNaN(Date.parse(since))) return reply({ ok: false, message: 'Bad time' }, 400)
        return rpc('scale_snapshot', { p_token: token, p_since: since })
      }
      const barcode = params.get('barcode')
      if (barcode === null) return rpc('scale_items', { p_token: token })
      if (!/^\d{8,14}$/.test(barcode)) return reply({ ok: false, message: 'Bad barcode' }, 400)
      const found = await lookUp(barcode)
      return Response.json({ ok: true, message: '', name: found.found ? found.name : '' })
    }
    if (request.method !== 'POST') return reply({ ok: false, message: 'Use GET or POST' }, 405)

    const body: unknown = await request.json().catch(() => null)
    const action = (body as { action?: unknown } | null)?.action
    if (action === 'add' || action === 'link' || action === 'undo') {
      const change = parseScaleChange(body)
      if ('error' in change) return reply({ ok: false, message: change.error }, 400)
      if (change.action === 'undo') return rpc('scale_undo', { p_token: token, p_entry_id: change.entryId })
      if (change.action === 'link') {
        return rpc('scale_link_barcode', { p_token: token, p_barcode: change.barcode, p_food_id: change.foodId })
      }
      // The numbers come from Open Food Facts when it knows the barcode, never from the scale.
      const found = change.barcode ? await lookUp(change.barcode) : null
      const per = found?.found ? found.per100g : null
      return rpc('scale_add_item', {
        p_token: token,
        p_name: change.name,
        p_barcode: change.barcode ?? null,
        p_kcal: per?.kcal ?? 0,
        p_protein: per?.protein ?? 0,
        p_carbs: per?.carbs ?? 0,
        p_fat: per?.fat ?? 0,
        p_pack_size: found?.found ? found.pack.grams : null,
        p_unit: change.unit ?? 'g',
        p_piece_grams: change.pieceGrams ?? null,
      })
    }

    const event = parseScaleEvent(body)
    if ('error' in event) return reply({ ok: false, message: event.error }, 400)

    return rpc('scale_event', {
      p_token: token,
      p_action: event.action,
      p_barcode: event.barcode ?? null,
      p_grams: event.grams,
      // Only sent when picked on the screen, so scanning works before the v1.4 database update.
      ...(event.foodId ? { p_food_id: event.foodId } : {}),
    })
  },
}
