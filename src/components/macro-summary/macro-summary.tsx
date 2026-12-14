import type { MacroSummaryProps } from '@/components/macro-summary/macro-summary.types'
import { formatGrams, formatKcal } from '@/lib/macros'

/** What this adds: calories and each macro, in four columns. */
export function MacroSummary({ macros }: MacroSummaryProps) {
  const cells = [
    { value: formatKcal(macros.kcal), label: 'kcal' },
    { value: `${formatGrams(macros.protein)}g`, label: 'Protein' },
    { value: `${formatGrams(macros.carbs)}g`, label: 'Carbs' },
    { value: `${formatGrams(macros.fat)}g`, label: 'Fat' },
  ]
  return (
    <dl className="grid grid-cols-4 gap-1 rounded-2xl bg-panel px-2 py-3.5 text-center">
      {cells.map((cell) => (
        <div key={cell.label} className="flex flex-col-reverse gap-0.5">
          <dt className="text-xs text-muted">{cell.label}</dt>
          <dd className="text-[17px] font-semibold">{cell.value}</dd>
        </div>
      ))}
    </dl>
  )
}
