-- open-macros v1.2: stock, so you know what you have and when it expires.
-- Paste into Supabase: SQL Editor, New query, Run. Safe to run more than once.

-- How big one pack is (grams for `g` foods, pieces for `piece` foods),
-- and how many packs you want at home before it counts as running low.
alter table public.foods add column if not exists pack_size numeric check (pack_size > 0);
alter table public.foods add column if not exists keep_at_least numeric not null default 1 check (keep_at_least >= 0);

-- One row for each pack you bought, with its own expiry date.
-- `amount_start` is in the food's unit: grams or pieces.
create table if not exists public.stock_packs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  food_id uuid not null references public.foods (id) on delete cascade,
  expires_on date,
  amount_start numeric not null check (amount_start > 0),
  binned_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists stock_packs_user_idx on public.stock_packs (user_id);

-- What was taken from a pack. A use with an entry comes from logging food,
-- and goes away with the entry, which puts the stock back.
-- A use with no entry is a manual fix, and can be negative to add some back.
create table if not exists public.stock_uses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pack_id uuid not null references public.stock_packs (id) on delete cascade,
  entry_id uuid references public.entries (id) on delete cascade,
  amount numeric not null,
  created_at timestamptz not null default now()
);
create index if not exists stock_uses_pack_idx on public.stock_uses (pack_id);
create index if not exists stock_uses_entry_idx on public.stock_uses (entry_id);

alter table public.stock_packs enable row level security;
alter table public.stock_uses enable row level security;

drop policy if exists "Own stock packs" on public.stock_packs;
create policy "Own stock packs" on public.stock_packs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own stock uses" on public.stock_uses;
create policy "Own stock uses" on public.stock_uses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
