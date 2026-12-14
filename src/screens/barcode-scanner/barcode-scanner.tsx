import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Field } from '@/components/field/field'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { isValidBarcode, normalizeBarcode } from '@/lib/barcode'
import type { BarcodeScannerProps, CameraStatus } from '@/screens/barcode-scanner/barcode-scanner.types'

const MESSAGES: Record<CameraStatus, string> = {
  starting: 'Starting the camera…',
  scanning: 'Line the barcode up inside the box',
  denied: 'Camera access is off. Allow it for this site in Settings, or type the number.',
  unsupported: 'This browser can’t use the camera here. Type the number instead.',
}

/** Full-screen camera that reads a food barcode, with typing the number as a fallback. */
export function BarcodeScanner({ onDetected, onClose }: BarcodeScannerProps) {
  const titleId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<CameraStatus>('starting')
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState<string | undefined>()
  const detected = useEffectEvent((code: string) => onDetected(code))

  useEffect(() => {
    if (typing) return
    const video = videoRef.current
    let stream: MediaStream | null = null
    let stopped = false
    let timer = 0
    const stop = () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }

    const start = async () => {
      if (!video || !navigator.mediaDevices?.getUserMedia) {
        setStatus('unsupported')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch {
        setStatus('denied')
        return
      }
      if (stopped) {
        stop()
        return
      }
      video.srcObject = stream
      await video.play().catch(() => undefined)
      setStatus('scanning')

      const { createReader } = await import('@/lib/barcode-reader')
      const reader = createReader()
      const tick = async () => {
        if (stopped) return
        if (video.readyState >= 2) {
          try {
            const found = await reader.detect(video)
            const code = found.map((b) => normalizeBarcode(b.rawValue)).find(isValidBarcode)
            if (code && !stopped) {
              stop()
              navigator.vibrate?.(30)
              detected(code)
              return
            }
          } catch {
            // A frame that can't be read; try the next one.
          }
        }
        timer = window.setTimeout(tick, 180)
      }
      void tick()
    }

    void start()
    return stop
  }, [typing])

  const submitTyped = () => {
    const code = normalizeBarcode(typed)
    if (!isValidBarcode(code)) {
      setTypedError('That doesn’t look like a barcode. Check the digits under the bars.')
      return
    }
    onDetected(code)
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex animate-fade-in flex-col bg-black text-white"
    >
      {!typing && (
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
      )}

      <div className="relative z-20 mx-auto flex w-full max-w-md items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
        <h2 id={titleId} className="text-[17px] font-semibold">
          {typing ? 'Type the barcode' : 'Scan a barcode'}
        </h2>
        <RoundButton label="Close" icon="x" tone="soft" onClick={onClose} />
      </div>

      {typing ? (
        <div className="relative z-10 mx-auto mt-6 flex w-full max-w-md flex-col gap-4 px-5">
          <div className="rounded-3xl bg-card p-5 text-ink">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                submitTyped()
              }}
              className="flex flex-col gap-4"
            >
              <Field
                label="The numbers under the bars"
                value={typed}
                onChange={(value) => {
                  setTyped(value)
                  setTypedError(undefined)
                }}
                inputMode="numeric"
                placeholder="5000159407236"
                error={typedError}
                autoFocus
              />
              <PrimaryButton type="submit">Look it up</PrimaryButton>
            </form>
          </div>
          <button type="button" onClick={() => setTyping(false)} className="h-11 text-[15px] font-medium text-white/80">
            Use the camera
          </button>
        </div>
      ) : (
        <>
          <div className="relative z-10 flex flex-1 items-center justify-center">
            <div className="relative h-44 w-72 overflow-hidden rounded-3xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
              {status === 'scanning' && (
                <div className="absolute inset-x-4 h-0.5 animate-scan rounded-full bg-brand shadow-[0_0_12px_2px] shadow-brand/60" />
              )}
            </div>
          </div>
          <div className="relative z-20 mx-auto flex w-full max-w-md flex-col items-center gap-3 px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center">
            <p role="status" className="text-[15px] text-white/90">
              {MESSAGES[status]}
            </p>
            <button
              type="button"
              onClick={() => setTyping(true)}
              className="h-12 rounded-full bg-white/15 px-5 text-[15px] font-medium backdrop-blur"
            >
              Type the number instead
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}
