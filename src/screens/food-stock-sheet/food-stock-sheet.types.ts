import type { DayKey } from '@/lib/dates'
import type { StockGroup } from '@/lib/stock'
import type { StockPack } from '@/lib/types'

export interface FoodStockSheetProps {
  group: StockGroup
  today: DayKey
  onAddMore: () => void
  onClose: () => void
}

export interface PackRowProps {
  pack: StockPack
  unitLabel: string
  today: DayKey
}
