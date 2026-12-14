import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** Demo mode keeps everything in this browser, so you can try the app without Supabase. */
export const isDemo = import.meta.env.VITE_DEMO === '1'

/** True when this isn't a demo but the Supabase settings are missing, so nothing can load. */
export const isMissingConfig = !isDemo && (!url || !key)

export const supabase: SupabaseClient | null =
  isDemo || !url || !key
    ? null
    : createClient(url, key, {
        auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
      })
