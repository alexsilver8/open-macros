-- open-macros v1.3: the kitchen scale.
-- Paste into Supabase: SQL Editor, New query, Run. Safe to run more than once.
--
-- The scale is an ESP32 with a load cell and a barcode scanner. It isn't
-- signed in with Google, so each scale gets its own secret token instead.
-- Only a hash of the token is stored: the app shows the token once.

create table if not exists public.scales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Kitchen scale',
  token_hash text not null unique,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists scales_user_idx on public.scales (user_id);

alter table public.scales enable row level security;

-- You can see and remove your own scales. New ones are made by `create_scale`.
drop policy if exists "Own scales" on public.scales;
create policy "Own scales" on public.scales
  for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Remove own scales" on public.scales;
create policy "Remove own scales" on public.scales
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.scale_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

-- Makes a scale for the signed-in person and returns its token, once.
create or replace function public.create_scale(p_name text default 'Kitchen scale')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_token text;
begin
  if v_user is null then
    raise exception 'Sign in first';
  end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.scales (user_id, name, token_hash)
  values (v_user, coalesce(nullif(trim(p_name), ''), 'Kitchen scale'), public.scale_token_hash(v_token));
  return v_token;
end;
$$;

-- What the scale sends.
--   refill: a new pack went in. Adds a pack of the food's pack size, or of
--           `p_grams` (what the scale weighed) when the food has no pack size.
--   use:    `p_grams` were taken out. Logs them to today's diary and takes
--           them from stock, oldest expiry first, like logging in the app.
-- Always answers {ok, message}, with a message short enough for a small screen.
create or replace function public.scale_event(p_token text, p_action text, p_barcode text, p_grams numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale public.scales;
  v_food public.foods;
  v_barcode text;
  v_grams numeric := round(coalesce(p_grams, 0));
  v_amount numeric;
  v_entry_id uuid;
  v_want numeric;
  v_take numeric;
  v_left numeric;
  v_pack record;
  v_kcal numeric;
begin
  select * into v_scale from public.scales where token_hash = public.scale_token_hash(p_token);
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Scale not connected');
  end if;
  update public.scales set last_seen_at = now() where id = v_scale.id;

  if p_action not in ('use', 'refill') then
    return jsonb_build_object('ok', false, 'message', 'Unknown action');
  end if;

  -- Same as normalizeBarcode in the app: digits only, UPC-A padded to 13.
  v_barcode := regexp_replace(coalesce(p_barcode, ''), '\D', '', 'g');
  if length(v_barcode) = 12 then
    v_barcode := '0' || v_barcode;
  end if;

  select * into v_food from public.foods
  where user_id = v_scale.user_id and barcode = v_barcode
  limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Add it in the app first');
  end if;
  if v_food.unit <> 'g' then
    return jsonb_build_object('ok', false, 'message', 'Counts pieces: use the app');
  end if;

  if p_action = 'refill' then
    v_amount := coalesce(v_food.pack_size, v_grams);
    if v_amount <= 0 then
      return jsonb_build_object('ok', false, 'message', 'Nothing on the scale');
    end if;
    insert into public.stock_packs (user_id, food_id, amount_start)
    values (v_scale.user_id, v_food.id, v_amount);
    return jsonb_build_object(
      'ok', true,
      'message', 'Added ' || round(v_amount) || ' g',
      'food', v_food.name,
      'grams', v_amount
    );
  end if;

  -- use
  if v_grams <= 0 then
    return jsonb_build_object('ok', false, 'message', 'Nothing was taken');
  end if;
  if v_grams > 5000 then
    return jsonb_build_object('ok', false, 'message', 'Weight looks wrong');
  end if;

  insert into public.entries (user_id, eaten_at, name, kind, items)
  values (
    v_scale.user_id, now(), v_food.name, 'food',
    jsonb_build_array(jsonb_build_object(
      'foodId', v_food.id,
      'name', v_food.name,
      'unit', v_food.unit,
      'pieceName', v_food.piece_name,
      'amount', v_grams,
      'per', jsonb_build_object(
        'kcal', v_food.kcal, 'protein', v_food.protein, 'carbs', v_food.carbs, 'fat', v_food.fat
      )
    ))
  )
  returning id into v_entry_id;

  -- Take it from stock, the pack that expires first first, like the app does.
  v_want := v_grams;
  for v_pack in
    select p.id, p.amount_start - coalesce((select sum(u.amount) from public.stock_uses u where u.pack_id = p.id), 0) as left_in_pack
    from public.stock_packs p
    where p.user_id = v_scale.user_id and p.food_id = v_food.id and p.binned_at is null
    order by p.expires_on asc nulls last, p.created_at asc
  loop
    exit when v_want <= 0;
    continue when v_pack.left_in_pack <= 0;
    v_take := least(v_want, v_pack.left_in_pack);
    insert into public.stock_uses (user_id, pack_id, entry_id, amount)
    values (v_scale.user_id, v_pack.id, v_entry_id, v_take);
    v_want := v_want - v_take;
  end loop;

  select coalesce(sum(greatest(0, p.amount_start - coalesce((select sum(u.amount) from public.stock_uses u where u.pack_id = p.id), 0))), 0)
  into v_left
  from public.stock_packs p
  where p.user_id = v_scale.user_id and p.food_id = v_food.id and p.binned_at is null;

  v_kcal := round(v_food.kcal * v_grams / 100);
  return jsonb_build_object(
    'ok', true,
    'message', 'Logged ' || v_grams || ' g, ' || v_kcal || ' kcal',
    'food', v_food.name,
    'grams', v_grams,
    'kcal', v_kcal,
    'left', round(v_left)
  );
end;
$$;

revoke all on function public.create_scale(text) from public, anon;
grant execute on function public.create_scale(text) to authenticated;

-- The scale calls this with the public key and its own token, so `anon` may run it.
revoke all on function public.scale_event(text, text, text, numeric) from public;
grant execute on function public.scale_event(text, text, text, numeric) to anon, authenticated;
