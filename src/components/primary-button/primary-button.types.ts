import type { ReactNode } from 'react'

export interface PrimaryButtonProps {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  busy?: boolean
  /** `outline` is the quieter look for things like Log out and Delete. */
  tone?: 'brand' | 'outline' | 'danger'
}
