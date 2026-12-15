import { afterEach, describe, expect, it, vi } from 'vitest'

const TOKEN = 'abcdef0123456789abcdef0123456789'

async function call(body: unknown, auth = `Bearer ${TOKEN}`) {
  const { default: handler } = await import('../../api/scale')
  return handler.fetch(
    new Request('https://example.test/api/scale', {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('/api/scale', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('passes the event to the database and returns its answer', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
    const fetch = vi.fn(async () => Response.json({ ok: true, message: 'Logged 45 g, 81 kcal' }))
    vi.stubGlobal('fetch', fetch)

    const response = await call({ action: 'use', barcode: '5000159407236', grams: 45.2 })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, message: 'Logged 45 g, 81 kcal' })
    expect(fetch).toHaveBeenCalledWith('https://db.test/rest/v1/rpc/scale_event', expect.objectContaining({ method: 'POST' }))
    const sent = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(sent).toEqual({ p_token: TOKEN, p_action: 'use', p_barcode: '5000159407236', p_grams: 45 })
  })

  it('lists the items for the screen', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
    const items = [{ id: 'a', name: 'Eggs' }]
    const fetch = vi.fn(async () => Response.json({ ok: true, items }))
    vi.stubGlobal('fetch', fetch)
    const { default: handler } = await import('../../api/scale')

    const response = await handler.fetch(
      new Request('https://example.test/api/scale', { headers: { Authorization: `Bearer ${TOKEN}` } }),
    )

    expect(await response.json()).toEqual({ ok: true, items })
    expect(fetch).toHaveBeenCalledWith('https://db.test/rest/v1/rpc/scale_items', expect.anything())
  })

  it('adds an item with the numbers from Open Food Facts', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
    const fetch = vi.fn(async (url: string) =>
      url.includes('openfoodfacts')
        ? Response.json({
            status: 1,
            product: { product_name: 'Oat drink', nutriments: { 'energy-kcal_100g': 47, proteins_100g: 1 }, product_quantity: 1000 },
          })
        : Response.json({ ok: true, message: 'Added Oat milk', id: 'x' }),
    )
    vi.stubGlobal('fetch', fetch)

    const response = await call({ action: 'add', name: 'Oat milk', barcode: '5099999999990' })

    expect(response.status).toBe(200)
    const rpcCall = (fetch.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.includes('scale_add_item'))
    expect(JSON.parse(rpcCall?.[1].body as string)).toMatchObject({ p_name: 'Oat milk', p_kcal: 47, p_protein: 1 })
  })

  it('turns away a request with no token', async () => {
    const response = await call({ action: 'use', barcode: '5000159407236', grams: 45 }, '')
    expect(response.status).toBe(401)
  })

  it('turns away a bad event before asking the database', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const response = await call({ action: 'use', barcode: 'nope', grams: 45 })
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})
