import { Link } from 'react-router'
import { Icon } from '@/components/icon/icon'
import type { RoundButtonProps } from '@/components/round-button/round-button.types'

const TONES = {
  card: 'bg-card text-ink',
  brand: 'bg-brand-fill text-white',
  soft: 'bg-soft text-ink',
  plain: 'bg-transparent text-ink',
}

export function RoundButton({ label, icon, to, onClick, tone = 'card', disabled }: RoundButtonProps) {
  const className = `flex size-11 shrink-0 items-center justify-center rounded-full ${TONES[tone]} active:scale-95 disabled:opacity-30 disabled:active:scale-100`
  const thin = icon === 'library' || icon === 'sliders' || icon === 'barcode'
  const size = thin ? 22 : 20

  if (to) {
    return (
      <Link to={to} viewTransition aria-label={label} className={className}>
        <Icon name={icon} size={size} strokeWidth={thin ? 1.8 : 2} />
      </Link>
    )
  }
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className={className}>
      <Icon name={icon} size={size} strokeWidth={thin ? 1.8 : 2} />
    </button>
  )
}
