// Loaded only when the scanner opens, so the ~1 MB reader never slows down the rest of the app.
// iPhone browsers have no built-in barcode reader for websites, so this uses
// ZXing compiled to WebAssembly, served from this app rather than a CDN.
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
})

/** A reader for the barcodes on food packaging. */
export function createReader() {
  return new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] })
}
