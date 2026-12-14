export type IconName =
  | 'library'
  | 'sliders'
  | 'chevron-left'
  | 'chevron-right'
  | 'search'
  | 'plus'
  | 'minus'
  | 'x'
  | 'check'
  | 'barcode'
  | 'box'

export interface IconProps {
  name: IconName
  size?: number
  strokeWidth?: number
  className?: string
}
