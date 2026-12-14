/** Shown when the app was built without its Supabase settings. */
export function SetupNeeded() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="font-display text-2xl font-semibold">Almost there</h1>
      <p className="text-[15px] text-muted">
        This copy of open-macros doesn’t know which Supabase project to use. Add{' '}
        <code className="text-ink">VITE_SUPABASE_URL</code> and{' '}
        <code className="text-ink">VITE_SUPABASE_PUBLISHABLE_KEY</code> to the project’s environment
        variables, then deploy again.
      </p>
      <p className="text-[15px] text-muted">
        To try it without Supabase, set <code className="text-ink">VITE_DEMO=1</code>.
      </p>
    </main>
  )
}
