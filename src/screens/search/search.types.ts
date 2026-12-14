import type { EntryItem, Meal } from '@/lib/types'

export type OpenSheet =
  | { kind: 'food'; item: EntryItem }
  | { kind: 'meal'; meal: Meal; items: EntryItem[] }

export type Lookup = { barcode: string; status: 'loading' | 'error' }

export interface ResultRowProps {
  index: number
  title: string
  isMeal: boolean
  detail: string
  kcal: number
  onOpen: () => void
}
