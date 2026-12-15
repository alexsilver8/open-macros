// GET  /api/scale  the items to show on the scale's screen
// POST /api/scale  a Use or Refill from the scale
// Called by the kitchen scale (firmware/pantry-scale). The scale sends its own
// token, made in Settings, and this passes the request on to the database,
// which checks the token. See docs/kitchen-scale.md.
import { bearerToken, parseScaleEvent, type ScaleReply } from '../src/lib/scale.js'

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

export default {
  async fetch(request: Request): Promise<Response> {
    const token = bearerToken(request.headers.get('Authorization'))
    if (!token) return reply({ ok: false, message: 'Scale not connected' }, 401)

    if (request.method === 'GET') return rpc('scale_items', { p_token: token })
    if (request.method !== 'POST') return reply({ ok: false, message: 'Use GET or POST' }, 405)

    const event = parseScaleEvent(await request.json().catch(() => null))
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
