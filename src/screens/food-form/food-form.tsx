import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Field } from '@/components/field/field'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Segmented } from '@/components/segmented/segmented'
import { TopBar } from '@/components/top-bar/top-bar'
import { useDeleteFood, useFoods, useSaveFood } from '@/lib/data/queries'
import { dayFromParams, searchPath } from '@/lib/routes'
import { formatKcal, kcalFromMacros, labelLooksOff, pieceLabel } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { Unit } from '@/lib/types'
import type { FoodFormBodyProps, FoodFormErrors } from '@/screens/food-form/food-form.types'

function FoodFormBody({ food, initialName, logDay }: FoodFormBodyProps) {
  const navigate = useNavigate()
  const save = useSaveFood()
  const remove = useDeleteFood()

  const [name, setName] = useState(food?.name ?? initialName)
  const [unit, setUnit] = useState<Unit>(food?.unit ?? 'g')
  const [pieceName, setPieceName] = useState(food?.pieceName ?? '')
  const [kcal, setKcal] = useState(food ? toInputValue(food.kcal) : '')
  const [protein, setProtein] = useState(food ? toInputValue(food.protein) : '')
  const [carbs, setCarbs] = useState(food ? toInputValue(food.carbs) : '')
  const [fat, setFat] = useState(food ? toInputValue(food.fat) : '')
  const [errors, setErrors] = useState<FoodFormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const back = logDay ? searchPath(logDay) : '/library'
  const numbers = {
    kcal: parseAmount(kcal),
    protein: protein.trim() ? parseAmount(protein) : 0,
    carbs: carbs.trim() ? parseAmount(carbs) : 0,
    fat: fat.trim() ? parseAmount(fat) : 0,
  }
  const allValid = Object.values(numbers).every((n) => n !== null)
  const perLabel = unit === 'g' ? 'Per 100 g' : `Per ${pieceLabel(pieceName || null, 1)}`

  const submit = () => {
    const next: FoodFormErrors = {}
    if (!name.trim()) next.name = 'Enter a name'
    if (numbers.kcal === null) next.kcal = 'Enter the calories from the label'
    if (numbers.protein === null) next.protein = 'Enter a number'
    if (numbers.carbs === null) next.carbs = 'Enter a number'
    if (numbers.fat === null) next.fat = 'Enter a number'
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
      },
      {
        onSuccess: (saved) =>
          navigate(logDay ? searchPath(logDay, { log: saved.id }) : '/library', { replace: true }),
        onError: () => setSaveError('Couldn’t save. Check your connection and try again.'),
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
      onSuccess: () => navigate('/library', { replace: true }),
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

        {saveError && (
          <p role="alert" className="text-center text-[13px] text-danger">
            {saveError}
          </p>
        )}

        <div className="mt-2 flex flex-col gap-3">
          <PrimaryButton type="submit" busy={save.isPending}>
            {logDay ? 'Save and log it' : 'Save food'}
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

  if (!id) return <FoodFormBody initialName={params.get('name') ?? ''} logDay={logDay} />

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
