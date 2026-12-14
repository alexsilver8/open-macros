/**
 * Barcodes as stored: digits only, with 12-digit UPC-A codes padded to
 * 13 digits so the same product matches whether it's read as UPC or EAN.
 */
export function normalizeBarcode(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.length === 12 ? `0${digits}` : digits
}

/** True for an EAN-8, UPC-A, EAN-13 or GTIN-14 whose check digit adds up. */
export function isValidBarcode(raw: string): boolean {
  const code = raw.replace(/\D/g, '')
  if (![8, 12, 13, 14].includes(code.length)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  // From the right, digits are weighted 3, 1, 3, 1...
  const sum = digits.reverse().reduce((total, d, i) => total + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}
