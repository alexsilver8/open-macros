import { memoryRepo } from '@/lib/data/memory-repo'
import type { Repo } from '@/lib/data/repo.types'
import { supabase } from '@/lib/data/supabase'
import { supabaseRepo } from '@/lib/data/supabase-repo'

export const repo: Repo = supabase ? supabaseRepo(supabase) : memoryRepo()
