// GET /api/food?barcode=5000159407236
// Looks a barcode up in Open Food Facts. It runs on Vercel rather than in the
// browser so every request carries this app's User-Agent, as Open Food Facts asks.
import { OFF_FIELDS, parseOffProduct } from '../src/lib/off.js'

const USER_AGENT = 'open-macros/1.1 (https://github.com/alexsilver8/open-macros)'

export default {
  async fetch(request: Request): Promise<Response> {
    const barcode = new URL(request.url).searchParams.get('barcode') ?? ''
    if (!/^\d{8,14}$/.test(barcode)) {
      return Response.json({ error: 'Send a barcode of 8 to 14 digits.' }, { status: 400 })
    }

    let response: Response
    try {
      response = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${OFF_FIELDS}`,
        { headers: { 'User-Agent': USER_AGENT } },
      )
    } catch {
      return Response.json({ error: 'Open Food Facts didn’t answer.' }, { status: 502 })
    }

    // Unknown products come back as 404 with a JSON body saying so.
    if (!response.ok && response.status !== 404) {
      return Response.json({ error: `Open Food Facts answered ${response.status}.` }, { status: 502 })
    }

    const json: unknown = await response.json().catch(() => null)
    return Response.json(parseOffProduct(barcode, json), {
      headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' },
    })
  },
}
