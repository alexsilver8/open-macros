import type { DayKey } from '@/lib/dates'
import type { Entry, EntryItem } from '@/lib/types'

export interface LogMealSheetProps {
  name: string
  mealId: string | null
  /** Each food with the amount to start at. */
  items: EntryItem[]
  /** The saved meal's amounts, to show "Saved: 200 g" next to any you change. */
  savedAmounts?: number[]
  day: DayKey
  /** Set when editing an entry: shows Save and Delete instead of Log. */
  entry?: Entry
  onClose: () => void
  onDone: () => void
}
