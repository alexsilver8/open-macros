import { useEffect, useRef, useState } from 'react'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** Ease-out cubic: fast at first, settling gently. */
export function easeOut(t: number): number {
  return 1 - (1 - t) ** 3
}

/**
 * A number that glides to `target` instead of jumping, starting from 0 on
 * first show. Jumps straight there when reduced motion is on.
 */
export function useCountUp(target: number, duration = 650): number {
  const [value, setValue] = useState(0)
  const current = useRef(0)

  useEffect(() => {
    const from = current.current
    const start = performance.now()
    const instant = prefersReducedMotion()
    let frame = 0
    const step = (now: number) => {
      const t = instant ? 1 : Math.min(1, (now - start) / duration)
      const next = from + (target - from) * easeOut(t)
      current.current = next
      setValue(next)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return value
}
