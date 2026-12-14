import type { StockGroup } from '@/lib/stock'

export interface StockRowProps {
  group: StockGroup
  index: number
  today: string
  onOpen: () => void
}

export type StockLookup = { barcode: string; status: 'loading' | 'error' }
