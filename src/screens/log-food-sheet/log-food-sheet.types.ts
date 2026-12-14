import type { DayKey } from '@/lib/dates'
import type { Entry, EntryItem } from '@/lib/types'

export interface LogFoodSheetProps {
  /** The food with the amount to start at: last time's amount, or the logged one when editing. */
  item: EntryItem
  /** The day it goes on. */
  day: DayKey
  /** Set when editing an entry: shows Save and Delete instead of Log. */
  entry?: Entry
  onClose: () => void
  onDone: () => void
}
