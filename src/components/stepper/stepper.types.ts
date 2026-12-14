export interface StepperProps {
  /** What's being changed, for screen readers, such as "rice". */
  label: string
  /** The amount as typed, so half-typed numbers like "2." survive. */
  value: string
  onChange: (value: string) => void
  step: number
  unitLabel: string
  size: 'large' | 'small'
}
