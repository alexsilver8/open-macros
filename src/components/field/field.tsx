import { useId } from 'react'
import type { FieldProps } from '@/components/field/field.types'

export function Field({ label, value, onChange, suffix, inputMode = 'text', placeholder, error, autoFocus }: FieldProps) {
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-muted">
        {label}
      </label>
      <div
        className={`flex h-[52px] items-center gap-2 rounded-[14px] border bg-card px-3.5 focus-within:border-brand ${error ? 'border-danger' : 'border-field'}`}
      >
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent p-0 text-base outline-none placeholder:text-muted/70"
        />
        {suffix && <span className="text-sm text-muted">{suffix}</span>}
      </div>
      {error && (
        <p id={errorId} className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
