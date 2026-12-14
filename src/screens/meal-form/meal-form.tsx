import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Field } from '@/components/field/field'
import { MacroSummary } from '@/components/macro-summary/macro-summary'
import { PrimaryButton } from '@/components/primary-button/primary-button'
import { RoundButton } from '@/components/round-button/round-button'
import { Stepper } from '@/components/stepper/stepper'
import { TopBar } from '@/components/top-bar/top-bar'
import { useDeleteMeal, useFoods, useMeals, useSaveMeal } from '@/lib/data/queries'
import { mealFoods } from '@/lib/library'
import { addMacros, macrosFor, ZERO } from '@/lib/macros'
import { parseAmount, toInputValue } from '@/lib/numbers'
import type { MealFormBodyProps, MealFormRow } from '@/screens/meal-form/meal-form.types'

function MealFormBody({ meal, foods }: MealFormBodyProps) {
  const navigate = useNavigate()
  const save = useSaveMeal()
  const remove = useDeleteMeal()
  const [name, setName] = useState(meal.name)
  const [rows, setRows] = useState<MealFormRow[]>(() =>
    mealFoods(meal, foods).map(({ food, amount }) => ({ food, amount: toInputValue(amount) })),
  )
  const [nameError, setNameError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const total = rows
    .map((row) => macrosFor(row.food, row.food.unit, parseAmount(row.amount) ?? 0))
    .reduce(addMacros, ZERO)

  const submit = () => {
    const items = rows
      .map((row) => ({ foodId: row.food.id, amount: parseAmount(row.amount) ?? 0 }))
      .filter((item) => item.amount > 0)
    setNameError(name.trim() ? undefined : 'Enter a name')
    if (!name.trim()) return
    if (items.length === 0) {
      setError('A meal needs at least one food with an amount')
      return
    }
    setError(null)
    save.mutate(
      { id: meal.id, name, items },
      {
        onSuccess: () => navigate('/library?tab=meals', { replace: true, viewTransition: true }),
        onError: () => setError('Couldn’t save. Check your connection and try again.'),
      },
    )
  }

  const deleteMeal = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    remove.mutate(meal.id, {
      onSuccess: () => navigate('/library?tab=meals', { replace: true, viewTransition: true }),
      onError: () => setError('Couldn’t delete. Check your connection and try again.'),
    })
  }

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <TopBar title="Edit meal" left={<RoundButton label="Back" icon="chevron-left" to="/library?tab=meals" />} />
      <div className="mx-5 mt-3 flex flex-col gap-5">
        <Field label="Name" value={name} onChange={setName} error={nameError} />

        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-medium text-muted">Foods in this meal</h2>
          <p className="-mt-1 text-[13px] text-muted">Set an amount to 0 to take a food out.</p>
          {rows.length === 0 ? (
            <p className="rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
              All the foods in this meal were deleted from your library.
            </p>
          ) : (
            <ul className="rounded-[20px] bg-card px-4">
              {rows.map((row, i) => (
                <li key={row.food.id} className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-0">
                  <span className="min-w-0 truncate text-[15px] font-medium">{row.food.name}</span>
                  <Stepper
                    label={row.food.name}
                    value={row.amount}
                    onChange={(value) => setRows((current) => current.map((r, j) => (j === i ? { ...r, amount: value } : r)))}
                    step={row.food.unit === 'g' ? 10 : 1}
                    unitLabel={row.food.unit === 'g' ? 'g' : 'pcs'}
                    size="small"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <MacroSummary macros={total} />

        {error && (
          <p role="alert" className="text-center text-[13px] text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-3">
          <PrimaryButton onClick={submit} busy={save.isPending}>
            Save meal
          </PrimaryButton>
          <PrimaryButton tone="danger" onClick={deleteMeal} busy={remove.isPending}>
            {confirmDelete ? 'Tap again to delete' : 'Delete meal'}
          </PrimaryButton>
          <p className="text-center text-[13px] text-muted">Meals you already logged stay as they are.</p>
        </div>
      </div>
    </div>
  )
}

export function MealForm() {
  const { id } = useParams()
  const meals = useMeals()
  const foods = useFoods()

  if (meals.isPending || foods.isPending) return null
  const meal = meals.data?.find((m) => m.id === id)
  if (!meal) {
    return (
      <div className="min-h-dvh">
        <TopBar title="Meal" left={<RoundButton label="Back" icon="chevron-left" to="/library?tab=meals" />} />
        <p className="mx-5 mt-6 rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
          This meal isn’t in your library any more.
        </p>
      </div>
    )
  }
  return <MealFormBody key={meal.id} meal={meal} foods={foods.data ?? []} />
}
