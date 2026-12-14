// Open Food Facts: turning its product data into a food for the New food form.
// Shared by the browser and the /api/food function, so it imports nothing.

/** Per 100 g values from the database. A value it doesn't have is null. */
export interface Per100g {
  kcal: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
}

export type BarcodeLookup =
  | { found: true; barcode: string; name: string; per100g: Per100g }
  | { found: false; barcode: string }

interface OffProduct {
  product_name?: string
  product_name_en?: string
  brands?: string
  nutriments?: Record<string, unknown>
}

export const OFF_FIELDS = 'product_name,product_name_en,brands,nutriments'

function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null
}

/** "Brand Product", unless the product name already starts with the brand. */
function productName(p: OffProduct): string {
  const name = (p.product_name_en || p.product_name || '').trim()
  const brand = (p.brands || '').split(',')[0]?.trim() ?? ''
  if (!brand) return name
  if (!name) return brand
  return name.toLowerCase().startsWith(brand.toLowerCase()) ? name : `${brand} ${name}`
}

/** Reads an Open Food Facts v2 product response. */
export function parseOffProduct(barcode: string, json: unknown): BarcodeLookup {
  const data = (json ?? {}) as { status?: number; product?: OffProduct }
  const product = data.product
  if (!product || data.status === 0) return { found: false, barcode }

  const n = product.nutriments ?? {}
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g'])
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : Math.round(kj / 4.184))
  const name = productName(product)
  const per100g = { kcal, protein: num(n['proteins_100g']), carbs: num(n['carbohydrates_100g']), fat: num(n['fat_100g']) }

  if (!name && Object.values(per100g).every((v) => v === null)) return { found: false, barcode }
  return { found: true, barcode, name, per100g }
}
