import type { ReactNode } from 'react'

export interface TopBarProps {
  title: string
  subtitle?: string
  left?: ReactNode
  right?: ReactNode
  /** Extra controls around the title, such as the day arrows. */
  beforeTitle?: ReactNode
  afterTitle?: ReactNode
}
