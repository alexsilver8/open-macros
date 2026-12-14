export interface BarcodeScannerProps {
  /** Called once with a valid, normalised barcode. */
  onDetected: (barcode: string) => void
  onClose: () => void
}

export type CameraStatus = 'starting' | 'scanning' | 'denied' | 'unsupported'
