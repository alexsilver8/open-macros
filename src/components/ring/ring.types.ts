import type { ReactNode } from 'react'

export interface RingProps {
  size: number
  stroke: number
  /** How full, from 0 to 1. */
  value: number
  /** A text colour class for the arc, such as `text-protein`. */
  colorClass: string
  label: string
  children?: ReactNode
}
