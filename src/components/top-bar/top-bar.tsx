import type { TopBarProps } from '@/components/top-bar/top-bar.types'

export function TopBar({ title, subtitle, left, right, beforeTitle, afterTitle }: TopBarProps) {
  return (
    <header className="flex items-center justify-between px-4 pt-4 pb-2">
      <div className="flex w-11 justify-start">{left}</div>
      <div className="flex items-center gap-1">
        {beforeTitle}
        <div className="flex min-w-28 flex-col items-center">
          <h1 className="text-[17px] font-semibold">{title}</h1>
          {subtitle && <span className="text-[13px] text-muted">{subtitle}</span>}
        </div>
        {afterTitle}
      </div>
      <div className="flex w-11 justify-end">{right}</div>
    </header>
  )
}
