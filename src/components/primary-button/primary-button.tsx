import type { PrimaryButtonProps } from '@/components/primary-button/primary-button.types'

const TONES = {
  brand: 'bg-brand-fill text-white',
  outline: 'border border-field bg-card text-ink',
  danger: 'border border-danger/40 bg-card text-danger',
}

export function PrimaryButton({ children, onClick, type = 'button', busy, tone = 'brand' }: PrimaryButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      aria-busy={busy}
      className={`flex h-14 w-full items-center justify-center rounded-full text-base font-semibold active:scale-[0.99] ${TONES[tone]} ${busy ? 'opacity-70' : ''}`}
    >
      {children}
    </button>
  )
}
