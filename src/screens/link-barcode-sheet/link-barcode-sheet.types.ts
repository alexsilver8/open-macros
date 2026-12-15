import type { Food } from '@/lib/types'

export interface LinkBarcodeSheetProps {
  barcode: string
  foods: Food[]
  /** Called once the barcode is saved on the picked food. */
  onLinked: (food: Food) => void
  /** It's something new: look it up and make a new food. */
  onNew: () => void
  onClose: () => void
}
