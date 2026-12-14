import type { ReactNode } from 'react'

/** Slides the sheet away, then runs `after` (or the sheet's onClose). */
export type CloseSheet = (after?: () => void) => void

export interface SheetProps {
  /** The id of the heading that names the sheet. */
  labelledBy: string
  onClose: () => void
  /** Gets `close`, so buttons inside can slide the sheet away before moving on. */
  children: (close: CloseSheet) => ReactNode
}
