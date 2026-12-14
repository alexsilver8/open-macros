import type { StockPack } from '@/lib/types'

/** How much is left in a pack: what it started with, minus everything taken out. Never below 0. */
export function packLeft(pack: StockPack): number {
  const used = pack.uses.reduce((sum, use) => sum + use.amount, 0)
  return Math.max(0, Math.round((pack.amountStart - used) * 10) / 10)
}

/** Packs that are still stock: not binned and not used up. Soonest expiry first, packs with no date last. */
export function openPacks(packs: StockPack[]): StockPack[] {
  return packs
    .filter((pack) => pack.binnedAt === null && packLeft(pack) > 0)
    .sort((a, b) => {
      if (a.expiresOn === b.expiresOn) return 0
      if (a.expiresOn === null) return 1
      if (b.expiresOn === null) return -1
      return a.expiresOn.localeCompare(b.expiresOn)
    })
}

/** The amount to record so a pack ends up with `left` in it. Positive takes some out, negative adds some back. */
export function fixAmount(pack: StockPack, left: number): number {
  return Math.round((packLeft(pack) - Math.max(0, left)) * 10) / 10
}
