import { OFF_FIELDS, parseOffProduct, type BarcodeLookup } from '@/lib/off'

/**
 * Looks a barcode up through the app's /api/food function. When that isn't
 * running (pnpm dev or pnpm demo), it asks Open Food Facts directly instead.
 */
export async function lookupBarcode(barcode: string): Promise<BarcodeLookup> {
  try {
    const response = await fetch(`/api/food?barcode=${barcode}`)
    const isJson = response.headers.get('content-type')?.includes('application/json')
    if (response.ok && isJson) return (await response.json()) as BarcodeLookup
    if (isJson && response.status !== 404) throw new Error('lookup failed')
  } catch (error) {
    if (error instanceof Error && error.message === 'lookup failed') throw error
  }

  const direct = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${OFF_FIELDS}`,
  )
  if (!direct.ok && direct.status !== 404) throw new Error('lookup failed')
  return parseOffProduct(barcode, await direct.json().catch(() => null))
}
