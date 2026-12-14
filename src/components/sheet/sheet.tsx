import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SheetProps } from '@/components/sheet/sheet.types'
import { prefersReducedMotion } from '@/lib/motion'

/** How long the slide-away takes, in step with `--animate-sheet-out`. */
const CLOSE_MS = 200

/** A panel that slides up from the bottom. Tap outside or press Escape to close it. */
export function Sheet({ labelledBy, onClose, children }: SheetProps) {
  const [closing, setClosing] = useState(false)

  const close = useCallback(
    (after?: () => void) => {
      if (closing) return
      setClosing(true)
      window.setTimeout(after ?? onClose, prefersReducedMotion() ? 0 : CLOSE_MS)
    },
    [closing, onClose],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [close])

  return createPortal(
    <div className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={() => close()}
        className={`absolute inset-0 bg-black/45 ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          className={`pointer-events-auto flex max-h-[92dvh] w-full max-w-md flex-col gap-5 overflow-y-auto rounded-t-[28px] bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] text-ink ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
        >
          <div className="h-[5px] w-9 shrink-0 self-center rounded-full bg-field" />
          {children(close)}
        </section>
      </div>
    </div>,
    document.body,
  )
}
