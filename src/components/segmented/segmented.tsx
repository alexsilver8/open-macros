import type { SegmentedProps } from '@/components/segmented/segmented.types'

export function Segmented<T extends string>({ label, options, value, onChange, tone }: SegmentedProps<T>) {
  const chosen = tone === 'brand' ? 'bg-brand-fill text-white' : 'bg-card text-ink font-semibold'

  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-1 rounded-[14px] bg-field/70 p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-11 rounded-[10px] text-[15px] font-medium ${option.value === value ? chosen : 'text-ink/75'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
