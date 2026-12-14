import type { Entry, Macros } from '@/lib/types'

export interface MacroCardProps {
  label: string
  left: number
  eaten: number
  target: number
  colorClass: string
}

export interface CalorieCardProps {
  eaten: Macros
  target: number
}

export interface EntryRowProps {
  entry: Entry
  onOpen: (entry: Entry) => void
}

export interface SelectRowProps {
  entry: Entry
  selected: boolean
  onToggle: (id: string) => void
}

export interface SaveMealPanelProps {
  entries: Entry[]
  onCancel: () => void
  onSaved: () => void
}
