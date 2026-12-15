import { useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { Field } from '@/components/field/field'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Segmented } from '@/components/segmented/segmented'
import { TopBar } from '@/components/top-bar/top-bar'
import { useDeleteFood, useFoods, useSaveFood } from '@/lib/data/queries'
import { dayFromParams, searchPath, stockPath } from '@/lib/routes'
import { formatKcal, kcalFromMacros, labelLooksOff, pieceLabel } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { Unit } from '@/lib/types'
import type { FoodFormBodyProps, FoodFormErrors, FoodPrefill } from '@/screens/food-form/food-form.types'

const fromScan = (value: number | null | undefined) => (value === null || value === undefined ? '' : toInputValue(value))

/** A friendlier message for the errors people can do something about. */
function saveErrorMessage(error: Error): string {
  if (/foods_user_barcode_idx|duplicate key/i.test(error.message)) {
    return 'You already have a food with this barcode. Find it in Library.'
  }
  if (/barcode/i.test(error.message)) {
    return 'Barcodes need the v1.1 database update. Run it, then save again.'
  }
  return 'Couldn’t save. Check your connection and try again.'
}

function FoodFormBody({ food, prefill, initialName, logDay, forStock }: FoodFormBodyProps) {
  const navigate = useNavigate()
  const save = useSaveFood()
  const remove = useDeleteFood()

  const [name, setName] = useState(food?.name ?? prefill?.name ?? initialName)
  const [unit, setUnit] = useState<Unit>(food?.unit ?? 'g')
  const [pieceName, setPieceName] = useState(food?.pieceName ?? '')
  const [kcal, setKcal] = useState(food ? toInputValue(food.kcal) : fromScan(prefill?.per100g?.kcal))
  const [protein, setProtein] = useState(food ? toInputValue(food.protein) : fromScan(prefill?.per100g?.protein))
  const [carbs, setCarbs] = useState(food ? toInputValue(food.carbs) : fromScan(prefill?.per100g?.carbs))
  const [fat, setFat] = useState(food ? toInputValue(food.fat) : fromScan(prefill?.per100g?.fat))
  const [barcode, setBarcode] = useState(food?.barcode ?? prefill?.barcode ?? null)
  const [linked, setLinked] = useState<string[]>(food?.linkedBarcodes ?? [])
  const [onScale, setOnScale] = useState(food?.onScale ?? false)
  const [pieceGrams, setPieceGrams] = useState(
    food?.pieceGrams != null ? toInputValue(food.pieceGrams) : /^eggs?$/i.test(food?.pieceName ?? '') ? '60' : '',
  )
  // Until you type in it, the pack size follows the scan for whichever unit is picked.
  const [packSizeText, setPackSizeText] = useState<string | null>(
    food ? (food.packSize === null ? '' : toInputValue(food.packSize)) : null,
  )
  const scannedPack = unit === 'g' ? prefill?.pack?.grams : prefill?.pack?.pieces
  const packSize = packSizeText ?? fromScan(scannedPack)
  const [errors, setErrors] = useState<FoodFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const back = forStock ? stockPath() : logDay ? searchPath(logDay) : '/library'
  const numbers = {
    kcal: parseAmount(kcal),
    protein: protein.trim() ? parseAmount(protein) : 0,
    carbs: carbs.trim() ? parseAmount(carbs) : 0,
    fat: fat.trim() ? parseAmount(fat) : 0,
  }
  const packAmount = packSize.trim() ? parseAmount(packSize) : null
  const allValid = Object.values(numbers).every((n) => n !== null)
  const pieceGramsAmount = pieceGrams.trim() ? parseAmount(pieceGrams) : null
  const perLabel = unit === 'g' ? 'Per 100 g' : `Per ${pieceLabel(pieceName || null, 1)}`

  const submit = () => {
    const next: FoodFormErrors = {}
    if (!name.trim()) next.name = 'Enter a name'
    if (numbers.kcal === null) next.kcal = 'Enter the calories from the label'
    if (numbers.protein === null) next.protein = 'Enter a number'
    if (numbers.carbs === null) next.carbs = 'Enter a number'
    if (numbers.fat === null) next.fat = 'Enter a number'
    if (packSize.trim() && !packAmount) next.packSize = 'Enter a number, or leave it empty'
    if (unit === 'piece' && pieceGrams.trim() && !pieceGramsAmount) next.pieceGrams = 'Enter a number, or leave it empty'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    save.mutate(
      {
        id: food?.id,
        name: name.trim(),
        unit,
        pieceName: unit === 'piece' ? pieceName.trim() || null : null,
        kcal: numbers.kcal ?? 0,
        protein: numbers.protein ?? 0,
        carbs: numbers.carbs ?? 0,
        fat: numbers.fat ?? 0,
        barcode,
        packSize: packAmount || null,
        keepAtLeast: food?.keepAtLeast ?? 1,
        linkedBarcodes: linked,
        onScale,
        pieceGrams: unit === 'piece' ? pieceGramsAmount || null : null,
      },
      {
        onSuccess: (saved) =>
          navigate(
            forStock ? stockPath(saved.id) : logDay ? searchPath(logDay, { log: saved.id }) : '/library',
            { replace: true, viewTransition: true },
          ),
        onError: (error) => setSaveError(saveErrorMessage(error)),
      },
    )
  }

  const deleteFood = () => {
    if (!food) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    remove.mutate(food.id, {
      onSuccess: () => navigate('/library', { replace: true, viewTransition: true }),
      onError: () => setSaveError('Couldn’t delete. Check your connection and try again.'),
    })
  }

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <TopBar
        title={food ? 'Edit food' : 'New food'}
        left={<RoundButton label="Back" icon="chevron-left" to={back} />}
      />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="mx-5 mt-3 flex flex-col gap-5"
      >
        {prefill && (
          <p role="status" className="rounded-2xl bg-card px-4 py-3 text-[13px] text-muted">
            {prefill.found
              ? 'Filled in from Open Food Facts. Check it against the label before saving.'
              : 'This barcode isn’t in Open Food Facts yet. Type the numbers from the label.'}
          </p>
        )}
        <Field
          label="Name"
          value={name}
          onChange={setName}
          placeholder="Greek yogurt"
          error={errors.name}
          autoFocus={!food && !initialName}
        />

        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-muted">Measured in</span>
          <Segmented
            label="Measured in"
            tone="brand"
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'g', label: 'Grams' },
              { value: 'piece', label: 'Pieces' },
            ]}
          />
        </div>

        {unit === 'piece' && (
          <Field label="What's one piece called? (optional)" value={pieceName} onChange={setPieceName} placeholder="scoop" />
        )}

        <div className="flex flex-col gap-3">
          <h2 className="mt-1 text-[15px] font-semibold">{perLabel}, from the label</h2>
          <Field
            label="Calories"
            value={kcal}
            onChange={setKcal}
            inputMode="decimal"
            suffix="kcal"
            error={errors.kcal}
          />
          <div className="grid grid-cols-3 gap-2.5">
            <Field label="Protein" value={protein} onChange={setProtein} inputMode="decimal" suffix="g" error={errors.protein} />
            <Field label="Carbs" value={carbs} onChange={setCarbs} inputMode="decimal" suffix="g" error={errors.carbs} />
            <Field label="Fat" value={fat} onChange={setFat} inputMode="decimal" suffix="g" error={errors.fat} />
          </div>
          {allValid && numbers.kcal !== null && kcal.trim() && (
            <p className="text-[13px] text-muted">
              Macros add up to {formatKcal(kcalFromMacros({ protein: numbers.protein ?? 0, carbs: numbers.carbs ?? 0, fat: numbers.fat ?? 0 }))} kcal.
              {labelLooksOff({ kcal: numbers.kcal, protein: numbers.protein ?? 0, carbs: numbers.carbs ?? 0, fat: numbers.fat ?? 0 }) && (
                <span className="text-danger"> That’s far from the calories you typed, so check the label.</span>
              )}
            </p>
          )}
        </div>

        <Field
          label="How much is in one pack? (optional)"
          value={packSize}
          onChange={setPackSizeText}
          inputMode="decimal"
          suffix={unit === 'g' ? 'g' : pieceLabel(pieceName || null, 2)}
          error={errors.packSize}
        />

        {unit === 'piece' && (
          <Field
            label="What does one weigh? (for the kitchen scale)"
            value={pieceGrams}
            onChange={setPieceGrams}
            inputMode="decimal"
            suffix="g"
            placeholder="60"
            error={errors.pieceGrams}
          />
        )}

        <label className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3">
          <span className="flex flex-col">
            <span className="text-[15px] font-medium">Show on the kitchen scale</span>
            <span className="text-[13px] text-muted">Pick it from the scale’s screen, for food with no barcode.</span>
          </span>
          <input
            type="checkbox"
            checked={onScale}
            onChange={(event) => setOnScale(event.target.checked)}
            className="size-6 shrink-0 accent-brand"
          />
        </label>

        {barcode && (
          <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2">
            <span className="text-[13px] text-muted">
              Barcode <span className="text-ink">{barcode}</span>
            </span>
            <button type="button" onClick={() => setBarcode(null)} className="h-11 text-[13px] font-medium text-danger">
              Remove
            </button>
          </div>
        )}

        {linked.length > 0 && (
          <div className="flex flex-col rounded-2xl bg-card px-4 py-1">
            <span className="pt-2 text-[13px] text-muted">Other brands linked to this item</span>
            {linked.map((code) => (
              <div key={code} className="flex items-center justify-between">
                <span className="text-[13px] text-ink">{code}</span>
                <button
                  type="button"
                  onClick={() => setLinked(linked.filter((c) => c !== code))}
                  className="h-11 text-[13px] font-medium text-danger"
                >
                  Unlink
                </button>
              </div>
            ))}
          </div>
        )}

        {saveError && (
          <p role="alert" className="text-center text-[13px] text-danger">
            {saveError}
          </p>
        )}

        <div className="mt-2 flex flex-col gap-3">
          <PrimaryButton type="submit" busy={save.isPending}>
            {forStock ? 'Save and add to stock' : logDay ? 'Save and log it' : 'Save food'}
          </PrimaryButton>
          {food && (
            <PrimaryButton tone="danger" onClick={deleteFood} busy={remove.isPending}>
              {confirmDelete ? 'Tap again to delete' : 'Delete food'}
            </PrimaryButton>
          )}
        </div>
      </form>
    </div>
  )
}

export function FoodForm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const foods = useFoods()
  const logDay = params.get('log') === '1' ? dayFromParams(params) : null
  const location = useLocation()
  const prefill = (location.state as { prefill?: FoodPrefill } | null)?.prefill

  if (!id) {
    return (
      <FoodFormBody
        prefill={prefill}
        initialName={params.get('name') ?? ''}
        logDay={logDay}
        forStock={params.get('stock') === '1'}
      />
    )
  }

  if (foods.isPending) return null
  const food = foods.data?.find((f) => f.id === id)
  if (!food) {
    return (
      <div className="min-h-dvh">
        <TopBar title="Food" left={<RoundButton label="Back" icon="chevron-left" to="/library" />} />
        <p className="mx-5 mt-6 rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
          This food isn’t in your library any more.
        </p>
      </div>
    )
  }
  return <FoodFormBody key={food.id} food={food} initialName="" logDay={null} />
}
