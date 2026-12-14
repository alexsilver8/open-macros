import { useEffect, useState } from 'react'
import type { RingProps } from '@/components/ring/ring.types'

export function Ring({ size, stroke, value, colorClass, label, children }: RingProps) {
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const target = Math.max(0, Math.min(1, value))

  // Start empty and fill on the next frame, so the arc sweeps round on first show.
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(target))
    return () => cancelAnimationFrame(frame)
  }, [target])

  const filled = shown * circumference

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-track"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ opacity: filled > 0.5 ? 1 : 0 }}
          className={`${colorClass} transition-[stroke-dasharray,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}
