import { Link, useSearchParams } from 'react-router'
import { Icon } from '@/components/icon/icon'
import { RoundButton } from '@/components/round-button/round-button'
import { Segmented } from '@/components/segmented/segmented'
import { TopBar } from '@/components/top-bar/top-bar'
import { useFoods, useMeals } from '@/lib/data/queries'
import { mealFoods } from '@/lib/library'
import { addMacros, formatKcal, macrosFor, pieceLabel, ZERO } from '@/lib/macros'
import type { LibraryRowProps, LibraryTab } from '@/screens/library/library.types'

function LibraryRow({ index, to, title, detail }: LibraryRowProps) {
  return (
    <li
      className="animate-row-in border-b border-line last:border-0"
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
    >
      <Link to={to} viewTransition className="flex items-center justify-between gap-3 px-4 py-2.5 active:bg-soft">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-[15px] font-medium">{title}</span>
          <span className="truncate text-xs text-muted">{detail}</span>
        </span>
        <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  )
}

export function Library() {
  const [params, setParams] = useSearchParams()
  const tab: LibraryTab = params.get('tab') === 'meals' ? 'meals' : 'foods'
  const foods = useFoods()
  const meals = useMeals()
  const foodList = foods.data ?? []
  const mealList = meals.data ?? []
  const query = tab === 'meals' ? meals : foods

  return (
    <div className="min-h-dvh pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <TopBar
        title="Library"
        left={<RoundButton label="Back to today" icon="chevron-left" to="/" />}
        right={<RoundButton label="New food" icon="plus" tone="brand" to="/library/foods/new" />}
      />

      <div className="mx-5 mt-3">
        <Segmented
          label="Show"
          tone="card"
          value={tab}
          onChange={(value) => setParams(value === 'meals' ? { tab: 'meals' } : {}, { replace: true })}
          options={[
            { value: 'foods', label: `Foods · ${foodList.length}` },
            { value: 'meals', label: `Meals · ${mealList.length}` },
          ]}
        />
      </div>

      <section className="mx-5 mt-4">
        {query.isError ? (
          <p className="rounded-[20px] bg-card px-4 py-6 text-center text-[15px]">
            Couldn’t load your library. Check your connection and try again.
          </p>
        ) : query.isPending ? (
          <div className="h-40 rounded-[20px] bg-card" aria-label="Loading" />
        ) : tab === 'foods' ? (
          foodList.length === 0 ? (
            <div className="rounded-[20px] bg-card px-4 py-6 text-center">
              <p className="text-[15px] font-medium">Add your first food</p>
              <p className="mt-1 text-[13px] text-muted">Tap + and type the numbers from its label.</p>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-[20px] bg-card">
              {foodList.map((food, index) => (
                <LibraryRow
                  index={index}
                  key={food.id}
                  to={`/library/foods/${food.id}`}
                  title={food.name}
                  detail={`${food.unit === 'g' ? 'Per 100 g' : `Per ${pieceLabel(food.pieceName, 1)}`} · ${formatKcal(food.kcal)} kcal`}
                />
              ))}
            </ul>
          )
        ) : mealList.length === 0 ? (
          <div className="rounded-[20px] bg-card px-4 py-6 text-center">
            <p className="text-[15px] font-medium">Save your first meal</p>
            <p className="mt-1 text-[13px] text-muted">
              On Today, tap Select, tick the foods you ate together, then Save as meal.
            </p>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-[20px] bg-card">
            {mealList.map((meal, index) => {
              const parts = mealFoods(meal, foodList)
              const kcal = parts.map(({ food, amount }) => macrosFor(food, food.unit, amount)).reduce(addMacros, ZERO).kcal
              return (
                <LibraryRow
                  index={index}
                  key={meal.id}
                  to={`/library/meals/${meal.id}`}
                  title={meal.name}
                  detail={`${parts.length === 1 ? '1 item' : `${parts.length} items`} · ${formatKcal(kcal)} kcal`}
                />
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
