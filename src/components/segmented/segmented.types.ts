export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedProps<T extends string> {
  label: string
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  /** `brand` fills the chosen option violet; `card` lifts it in white like a tab. */
  tone: 'brand' | 'card'
}
