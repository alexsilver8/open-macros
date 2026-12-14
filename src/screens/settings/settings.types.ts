import type { Targets } from '@/lib/types'

export interface TargetsFormProps {
  targets: Targets
}

export interface TargetRowProps {
  label: string
  value: string
  unit: string
  onChange: (value: string) => void
  /** A text colour class for the dot that matches the ring, such as `text-protein`. */
  dotClass?: string
}
