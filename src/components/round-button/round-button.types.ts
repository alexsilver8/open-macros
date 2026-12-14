import type { IconName } from '@/components/icon/icon.types'

export interface RoundButtonProps {
  label: string
  icon: IconName
  /** A link when set, otherwise a button. */
  to?: string
  onClick?: () => void
  tone?: 'card' | 'brand' | 'soft' | 'plain'
  disabled?: boolean
}
