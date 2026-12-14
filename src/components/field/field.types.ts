export interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  suffix?: string
  inputMode?: 'text' | 'decimal' | 'numeric'
  placeholder?: string
  error?: string
  autoFocus?: boolean
}
