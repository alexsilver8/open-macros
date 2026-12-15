import type { Food, Meal, Targets } from '@/lib/types'

// Keep these in step with handle_new_user() in supabase/migrations/0001_init.sql.

export const STARTER_TARGETS: Targets = { kcal: 2800, protein: 180, carbs: 380, fat: 60 }

export const STARTER_FOODS: Food[] = [
  { id: 'egg', name: 'Eggs', unit: 'piece', pieceName: 'egg', barcode: null, packSize: null, keepAtLeast: 1, linkedBarcodes: [], pieceGrams: 60, onScale: false, kcal: 72, protein: 6.3, carbs: 0.4, fat: 4.8 },
  { id: 'rice', name: 'Rice, cooked', unit: 'g', pieceName: null, barcode: null, packSize: null, keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false, kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 },
  { id: 'broccoli', name: 'Broccoli', unit: 'g', pieceName: null, barcode: null, packSize: null, keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false, kcal: 34, protein: 2.8, carbs: 6.6, fat: 0.4 },
  { id: 'chicken', name: 'Chicken breast, cooked', unit: 'g', pieceName: null, barcode: null, packSize: null, keepAtLeast: 1, linkedBarcodes: [], pieceGrams: null, onScale: false, kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
]

export const STARTER_MEALS: Meal[] = [
  {
    id: 'eggs-rice-veg',
    name: 'Eggs, rice and veg',
    items: [
      { foodId: 'egg', amount: 3 },
      { foodId: 'rice', amount: 200 },
      { foodId: 'broccoli', amount: 150 },
    ],
  },
]
