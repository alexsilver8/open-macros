import type { ReactNode } from 'react'

export interface SheetProps {
  /** The id of the heading that names the sheet. */
  labelledBy: string
  onClose: () => void
  children: ReactNode
}
