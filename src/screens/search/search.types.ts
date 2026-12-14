import type { EntryItem, Meal } from '@/lib/types'

export type OpenSheet =
  | { kind: 'food'; item: EntryItem }
  | { kind: 'meal'; meal: Meal; items: EntryItem[] }

export interface ResultRowProps {
  title: string
  isMeal: boolean
  detail: string
  kcal: number
  onOpen: () => void
}
