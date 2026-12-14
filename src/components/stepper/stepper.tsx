import { useId } from 'react'
import { Icon } from '@/components/icon/icon'
import type { StepperProps } from '@/components/stepper/stepper.types'
import { parseAmount, stepAmount } from '@/lib/numbers'

export function Stepper({ label, value, onChange, step, unitLabel, size }: StepperProps) {
  const id = useId()
  const large = size === 'large'

  const nudge = (direction: 1 | -1) => {
    onChange(String(stepAmount(parseAmount(value) ?? 0, step, direction)))
  }

  const button = large ? 'size-14' : 'size-11'

  return (
    <div className={`flex items-center ${large ? 'justify-between' : 'gap-1'}`}>
      <button
        type="button"
        aria-label={`Less ${label}`}
        onClick={() => nudge(-1)}
        className={`${button} flex shrink-0 items-center justify-center rounded-full bg-soft active:scale-95`}
      >
        <Icon name="minus" size={large ? 20 : 16} />
      </button>
      <label htmlFor={id} className={`flex items-baseline justify-center ${large ? 'gap-1.5' : 'w-20 gap-1'}`}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          aria-label={`Amount of ${label} in ${unitLabel}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          className={
            large
              ? 'w-32 bg-transparent p-0 text-right font-display text-5xl font-semibold outline-none'
              : 'w-11 bg-transparent p-0 text-right text-base font-semibold outline-none'
          }
        />
        <span className={large ? 'w-12 text-xl font-medium text-muted' : 'text-[13px] text-muted'}>
          {unitLabel}
        </span>
      </label>
      <button
        type="button"
        aria-label={`More ${label}`}
        onClick={() => nudge(1)}
        className={`${button} flex shrink-0 items-center justify-center rounded-full bg-soft active:scale-95`}
      >
        <Icon name="plus" size={large ? 20 : 16} />
      </button>
    </div>
  )
}
