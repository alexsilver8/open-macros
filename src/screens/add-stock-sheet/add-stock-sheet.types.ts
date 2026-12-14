import type { Food } from '@/lib/types'

export interface AddStockSheetProps {
  foods: Food[]
  /** The food to add, or undefined to pick one first. */
  food?: Food
  onPick: (food: Food | undefined) => void
  /** Closes the sheet and opens the barcode scanner. */
  onScan: () => void
  onClose: () => void
  onDone: () => void
}
