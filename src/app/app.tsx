import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { useAuth } from '@/lib/data/auth'
import { isMissingConfig } from '@/lib/data/supabase'
import { FoodForm } from '@/screens/food-form/food-form'
import { Library } from '@/screens/library/library'
import { Login } from '@/screens/login/login'
import { MealForm } from '@/screens/meal-form/meal-form'
import { Search } from '@/screens/search/search'
import { Settings } from '@/screens/settings/settings'
import { SetupNeeded } from '@/screens/setup-needed/setup-needed'
import { Stock } from '@/screens/stock/stock'
import { Today } from '@/screens/today/today'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
  },
})

/** The phone-width column every screen sits in. */
function Shell() {
  return (
    <div className="mx-auto min-h-dvh max-w-md pt-[env(safe-area-inset-top)]">
      <Outlet />
    </div>
  )
}

function RequireAccount() {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'loading') return null
  if (auth.status === 'signed-out') return <Navigate to={`/login${location.search}`} replace />
  return <Outlet />
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/login', element: <Login /> },
      {
        element: <RequireAccount />,
        children: [
          { path: '/', element: <Today /> },
          { path: '/search', element: <Search /> },
          { path: '/library', element: <Library /> },
          { path: '/library/foods/new', element: <FoodForm /> },
          { path: '/library/foods/:id', element: <FoodForm /> },
          { path: '/library/meals/:id', element: <MealForm /> },
          { path: '/settings', element: <Settings /> },
          { path: '/stock', element: <Stock /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function App() {
  if (isMissingConfig) return <SetupNeeded />
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
