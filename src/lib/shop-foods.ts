import type { Food, FoodDraft } from '@/lib/types'

/** Name, barcode, grams in the pack (null when not known), then kcal, protein, carbs and fat per 100 g. */
type Row = [
  name: string,
  barcode: string | null,
  packSize: number | null,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
]

// Dunnes Stores own-brand foods, as sold unless the name says cooked. Collected in
// December 2026 from each product's Open Food Facts page, except the jasmine rice,
// which is worked out from Nutracheck's figures for half a pack.
const DUNNES_ROWS: Row[] = [
  // Meat and fish
  ['Lean Beef Mince 5%', '5099874342960', 330, 129, 20, 0, 4.9],
  ['Simply Better Angus Steak Mince', '5099874228394', null, 125, 21, 1.1, 3.8],
  ['Turkey Breast Mince', '5099874386896', null, 105, 24, 0, 0.8],
  ['Chicken Breast Fillets', '5099874402053', 970, 108, 23, 0.5, 1.4],
  ['Salmon Darnes', '5099874276135', 600, 204, 19, 0.3, 14],
  ['Tuna Chunks in Brine', '5099874077206', null, 130, 30, 0, 0.8],
  // Rice, pasta and grains
  ['Sticky Jasmine Rice, cooked', null, 250, 178, 3.3, 36.8, 1.6],
  ['Basmati Rice, dry', '5099874077282', 1000, 355, 9, 77, 1],
  ['Spaghetti, dry', '5099874077329', 450, 353, 13, 70, 1.6],
  ['Fusilli Pasta, dry', '5099874241225', null, 344, 14, 68, 1.5],
  ['Porridge Oats', '5099874173861', 1000, 363, 12, 64, 4.8],
  ['Bran Flakes', '5099874173922', 500, 356, 17, 64, 2.4],
  // Bread
  ['Wholemeal Sliced Bread', '5099874087540', null, 236, 11, 48, 2],
  ['White Sliced Bread', '5099874050315', null, 236, 9, 49, 2],
  ['Plain Tortilla Wraps', '5099874295297', 512, 305, 8.8, 54.7, 4.8],
  // Dairy
  ['Greek Yogurt 0% Fat', '5099874224525', null, 64, 10.4, 5.4, 0.3],
  ['Natural Greek Yogurt', '5099874224532', null, 130, 6.2, 3.7, 10],
  ['Cottage Cheese', '5099874212560', null, 74, 9.7, 5.2, 1.6],
  ['Extra Mature Cheddar', '5099874212027', 180, 390, 25, 0.5, 32],
  ['Mild Mozzarella', '5099874212263', null, 294, 25, 0.9, 21],
  ['Whole Milk', '5099874079798', 2000, 64, 3.3, 4.7, 3.5],
  ['Low Fat Milk', '5099874079750', 1000, 47, 3.4, 5, 1.5],
  ['Protein Milk', '5099874256052', 1000, 50, 5, 5, 1],
  ['Unsweetened Soya Milk', '5099874304807', null, 37, 3.9, 1.1, 1.8],
  // Tins, jars, fruit and veg
  ['Smooth Peanut Butter', '5099874276357', null, 590, 30, 7, 50],
  ['Baked Beans', '5099874167020', 420, 78, 4.7, 12.3, 0.4],
  ['Chickpeas', '5099874234753', null, 124, 7.4, 15, 2.3],
  ['Chopped Tomatoes', '5099874006619', null, 21, 0.9, 3.7, 0.1],
  ['Sweetcorn', '5099874308003', 285, 76, 2.8, 11, 1.7],
  ['Frozen Blueberries', '5099874230953', null, 40, 0.9, 9.1, 0.2],
  ['Light Oven Chips', '5099874295853', null, 118, 1.9, 21, 2.3],
]

// Foods from other brands, collected the same way.
const OTHER_ROWS: Row[] = [
  // Dry powder. A full serving is 280 g (4 scoops). The barcode is the Cookies & Cream 2.27 kg bag.
  ['Mutant Mass', '0627933026800', 2270, 393, 20, 72.9, 2.1],
]

export const SHOP_FOODS: FoodDraft[] = [
  ...DUNNES_ROWS.map(([name, ...rest]): Row => [`Dunnes ${name}`, ...rest]),
  ...OTHER_ROWS,
].map(
  ([name, barcode, packSize, kcal, protein, carbs, fat]) => ({
    name,
    unit: 'g',
    pieceName: null,
    barcode,
    packSize,
    keepAtLeast: 1,
    linkedBarcodes: [],
    pieceGrams: null,
    onScale: false,
    kcal,
    protein,
    carbs,
    fat,
  }),
)

function inLibrary(shopFood: FoodDraft, foods: Food[]): boolean {
  const { barcode } = shopFood
  return foods.some(
    (food) =>
      food.name.trim().toLowerCase() === shopFood.name.toLowerCase() ||
      (barcode !== null && (food.barcode === barcode || food.linkedBarcodes.includes(barcode))),
  )
}

/** Shop foods with every word of the query in their name, leaving out the ones already in your library. */
export function searchShopFoods(query: string, foods: Food[]): FoodDraft[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return SHOP_FOODS.filter((shopFood) => {
    const name = shopFood.name.toLowerCase()
    return words.every((word) => name.includes(word)) && !inLibrary(shopFood, foods)
  })
}
