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
