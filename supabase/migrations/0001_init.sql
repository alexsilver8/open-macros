-- open-macros database.
-- Paste this whole file into Supabase: SQL Editor, New query, Run.
--
-- Four tables, each row owned by one user. Row level security means
-- the app can only ever read and change the signed-in user's own rows.

-- Your daily targets.
create table public.targets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kcal numeric not null default 2800 check (kcal >= 0),
  protein numeric not null default 180 check (protein >= 0),
  carbs numeric not null default 380 check (carbs >= 0),
  fat numeric not null default 60 check (fat >= 0),
  updated_at timestamptz not null default now()
);

-- Foods in your library. `g` foods hold values per 100 g, `piece` foods per piece.
create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  unit text not null check (unit in ('g', 'piece')),
  piece_name text,
  kcal numeric not null check (kcal >= 0),
  protein numeric not null default 0 check (protein >= 0),
  carbs numeric not null default 0 check (carbs >= 0),
  fat numeric not null default 0 check (fat >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index foods_user_id_idx on public.foods (user_id);

-- Saved meals. `items` is a list of {"foodId": "...", "amount": 200}.
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meals_user_id_idx on public.meals (user_id);

-- What you ate. Each entry keeps its own copy of the numbers in `items`,
-- so editing or deleting a food never changes your history.
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_at timestamptz not null,
  name text not null,
  kind text not null check (kind in ('food', 'meal')),
  meal_id uuid references public.meals (id) on delete set null,
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now()
);
create index entries_user_eaten_idx on public.entries (user_id, eaten_at);

-- Row level security: every table, every action, your own rows only.
alter table public.targets enable row level security;
alter table public.foods enable row level security;
alter table public.meals enable row level security;
alter table public.entries enable row level security;

create policy "Own targets" on public.targets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own foods" on public.foods
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own meals" on public.meals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own entries" on public.entries
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- On your first sign-in: default targets, starter foods and one saved meal.
-- The values are standard ones: check them against your own labels in Library.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  egg_id uuid;
  rice_id uuid;
  broccoli_id uuid;
begin
  insert into public.targets (user_id) values (new.id);

  insert into public.foods (user_id, name, unit, piece_name, kcal, protein, carbs, fat)
  values (new.id, 'Eggs', 'piece', 'egg', 72, 6.3, 0.4, 4.8)
  returning id into egg_id;

  insert into public.foods (user_id, name, unit, piece_name, kcal, protein, carbs, fat)
  values (new.id, 'Rice, cooked', 'g', null, 130, 2.7, 28.2, 0.3)
  returning id into rice_id;

  insert into public.foods (user_id, name, unit, piece_name, kcal, protein, carbs, fat)
  values (new.id, 'Broccoli', 'g', null, 34, 2.8, 6.6, 0.4)
  returning id into broccoli_id;

  insert into public.foods (user_id, name, unit, piece_name, kcal, protein, carbs, fat)
  values (new.id, 'Chicken breast, cooked', 'g', null, 165, 31, 0, 3.6);

  insert into public.meals (user_id, name, items)
  values (
    new.id,
    'Eggs, rice and veg',
    jsonb_build_array(
      jsonb_build_object('foodId', egg_id, 'amount', 3),
      jsonb_build_object('foodId', rice_id, 'amount', 200),
      jsonb_build_object('foodId', broccoli_id, 'amount', 150)
    )
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
