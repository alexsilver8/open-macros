// POST /api/scale
// Called by the kitchen scale (firmware/pantry-scale). The scale sends its own
// token, made in Settings, and this passes the event on to the database, which
// adds stock or logs what was taken. See docs/kitchen-scale.md.
import { bearerToken, parseScaleEvent, type ScaleReply } from '../src/lib/scale.js'

// Vercel gives functions the project's environment variables. Read through
// globalThis because this folder is type-checked with the browser's types.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

const reply = (body: ScaleReply, status = 200) => Response.json(body, { status })

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return reply({ ok: false, message: 'Use POST' }, 405)

    const token = bearerToken(request.headers.get('Authorization'))
    if (!token) return reply({ ok: false, message: 'Scale not connected' }, 401)

    const event = parseScaleEvent(await request.json().catch(() => null))
    if ('error' in event) return reply({ ok: false, message: event.error }, 400)

    const url = env.VITE_SUPABASE_URL
    const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key) return reply({ ok: false, message: 'Server not set up' }, 500)

    let response: Response
    try {
      response = await fetch(`${url}/rest/v1/rpc/scale_event`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_token: token, p_action: event.action, p_barcode: event.barcode, p_grams: event.grams }),
      })
    } catch {
      return reply({ ok: false, message: 'Database offline' }, 502)
    }
    if (!response.ok) return reply({ ok: false, message: `Database error ${response.status}` }, 502)

    const result = (await response.json().catch(() => null)) as ScaleReply | null
    if (!result || typeof result.message !== 'string') return reply({ ok: false, message: 'Odd answer' }, 502)
    return reply(result, result.ok ? 200 : 422)
  },
}
