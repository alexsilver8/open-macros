-- open-macros v1.4: one item, many brands.
-- Paste into Supabase: SQL Editor, New query, Run. Safe to run more than once.
--
-- Different brands of rice or pasta can count as one item: each food keeps
-- the barcodes of other brands you've linked to it. Foods counted in pieces,
-- like eggs, can say what one weighs, so the kitchen scale can count them.
-- Foods marked `on_scale` show as tiles on the scale's screen, for picking
-- loose food that has no barcode. The scale can also add items and link
-- new barcodes itself.

alter table public.foods add column if not exists linked_barcodes text[] not null default '{}';
alter table public.foods add column if not exists piece_grams numeric check (piece_grams > 0);
alter table public.foods add column if not exists on_scale boolean not null default false;

-- Eggs are about 60 g each. Change it on the food if yours are bigger or smaller.
update public.foods set piece_grams = 60
where unit = 'piece' and piece_grams is null and (piece_name ilike 'egg%' or name ilike 'egg%');

-- The list on the scale's screen, for loose food like fruit and veg.
create or replace function public.scale_items(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale public.scales;
begin
  select * into v_scale from public.scales where token_hash = public.scale_token_hash(p_token);
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Scale not connected');
  end if;
  update public.scales set last_seen_at = now() where id = v_scale.id;
  -- Most used in the last 60 days first, so fruit and veg you eat often are on top.
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by uses.n desc, f.name)
    from public.foods f
    cross join lateral (
      select count(*) as n
      from public.entries e, jsonb_array_elements(e.items) as item
      where e.user_id = v_scale.user_id
        and e.eaten_at > now() - interval '60 days'
        and item ->> 'foodId' = f.id::text
    ) uses
    where f.user_id = v_scale.user_id and f.on_scale
  ), '[]'::jsonb));
end;
$$;

revoke all on function public.scale_items(text) from public;
grant execute on function public.scale_items(text) to anon, authenticated;

-- The scale can now pick a food from its list instead of scanning,
-- so scale_event takes a food id too. Replaces the v1.3 version.
drop function if exists public.scale_event(text, text, text, numeric);

-- What the scale sends.
--   refill: a new pack went in. Adds a pack of the food's pack size, or of
--           `p_grams` (what the scale weighed) when the food has no pack size.
--           Foods counted in pieces turn grams into pieces with `piece_grams`.
--   use:    `p_grams` were taken out. Logs them to today's diary and takes
--           them from stock, oldest expiry first, like logging in the app.
-- Always answers {ok, message}, with a message short enough for a small screen.
create or replace function public.scale_event(p_token text, p_action text, p_barcode text, p_grams numeric, p_food_id uuid default null)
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
  v_unit text;
  v_used numeric;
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

  if p_food_id is not null then
    select * into v_food from public.foods where user_id = v_scale.user_id and id = p_food_id;
  else
    select * into v_food from public.foods
    where user_id = v_scale.user_id and (barcode = v_barcode or v_barcode = any(linked_barcodes))
    order by (barcode = v_barcode) is true desc
    limit 1;
  end if;
  if not found then
    -- The scale then asks which item it is, or adds a new one.
    return jsonb_build_object('ok', false, 'code', 'unknown', 'message', 'New barcode');
  end if;
  if v_food.unit = 'piece' and v_food.piece_grams is null then
    return jsonb_build_object('ok', false, 'message', 'Set its weight in app');
  end if;
  v_unit := case when v_food.unit = 'g' then ' g' else ' x ' || coalesce(v_food.piece_name, 'piece') end;

  if p_action = 'refill' then
    v_amount := coalesce(
      v_food.pack_size,
      case when v_food.unit = 'g' then v_grams else round(v_grams / v_food.piece_grams) end
    );
    if v_amount <= 0 then
      return jsonb_build_object('ok', false, 'message', 'Nothing on the scale');
    end if;
    insert into public.stock_packs (user_id, food_id, amount_start)
    values (v_scale.user_id, v_food.id, v_amount);
    return jsonb_build_object(
      'ok', true,
      'message', 'Added ' || trim_scale(round(v_amount, 1)) || v_unit,
      'food', v_food.name,
      'amount', v_amount
    );
  end if;

  -- use
  if v_grams > 5000 then
    return jsonb_build_object('ok', false, 'message', 'Weight looks wrong');
  end if;
  -- How much was used, in the food's unit: grams, or whole pieces by weight.
  v_used := case when v_food.unit = 'g' then v_grams else round(v_grams / v_food.piece_grams) end;
  if v_used <= 0 then
    return jsonb_build_object('ok', false, 'message', 'Nothing was taken');
  end if;

  insert into public.entries (user_id, eaten_at, name, kind, items)
  values (
    v_scale.user_id, now(), v_food.name, 'food',
    jsonb_build_array(jsonb_build_object(
      'foodId', v_food.id,
      'name', v_food.name,
      'unit', v_food.unit,
      'pieceName', v_food.piece_name,
      'amount', v_used,
      'per', jsonb_build_object(
        'kcal', v_food.kcal, 'protein', v_food.protein, 'carbs', v_food.carbs, 'fat', v_food.fat
      )
    ))
  )
  returning id into v_entry_id;

  -- Take it from stock, the pack that expires first first, like the app does.
  v_want := v_used;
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

  v_kcal := round(case when v_food.unit = 'g' then v_food.kcal * v_used / 100 else v_food.kcal * v_used end);
  return jsonb_build_object(
    'ok', true,
    'message', 'Logged ' || v_used || v_unit || ', ' || v_kcal || ' kcal',
    'food', v_food.name,
    'amount', v_used,
    'kcal', v_kcal,
    'left', round(v_left)
  );
end;
$$;

revoke all on function public.scale_event(text, text, text, numeric, uuid) from public;
grant execute on function public.scale_event(text, text, text, numeric, uuid) to anon, authenticated;

-- Adds an item from the scale's screen: a new barcode, or the "+ Add" tile.
-- The name comes from the scale; the numbers from Open Food Facts when /api/scale
-- found the barcode there, otherwise 0 until you fill them in in the app.
-- Items with no barcode are shown on the scale's screen straight away.
create or replace function public.scale_add_item(
  p_token text, p_name text, p_barcode text default null,
  p_kcal numeric default 0, p_protein numeric default 0, p_carbs numeric default 0, p_fat numeric default 0,
  p_pack_size numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale public.scales;
  v_name text := left(trim(coalesce(p_name, '')), 80);
  v_barcode text := nullif(regexp_replace(coalesce(p_barcode, ''), '\D', '', 'g'), '');
  v_food public.foods;
begin
  select * into v_scale from public.scales where token_hash = public.scale_token_hash(p_token);
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Scale not connected');
  end if;
  if v_name = '' then
    return jsonb_build_object('ok', false, 'message', 'Type a name');
  end if;
  if length(v_barcode) = 12 then
    v_barcode := '0' || v_barcode;
  end if;

  -- Already known? Then that's the item.
  if v_barcode is not null then
    select * into v_food from public.foods
    where user_id = v_scale.user_id and (barcode = v_barcode or v_barcode = any(linked_barcodes))
    limit 1;
    if found then
      return jsonb_build_object('ok', true, 'id', v_food.id, 'name', v_food.name, 'message', 'Already added');
    end if;
  end if;

  insert into public.foods (user_id, name, unit, kcal, protein, carbs, fat, barcode, pack_size, on_scale)
  values (
    v_scale.user_id, v_name, 'g',
    greatest(coalesce(p_kcal, 0), 0), greatest(coalesce(p_protein, 0), 0),
    greatest(coalesce(p_carbs, 0), 0), greatest(coalesce(p_fat, 0), 0),
    v_barcode, case when p_pack_size > 0 then p_pack_size end, v_barcode is null
  )
  returning * into v_food;
  return jsonb_build_object('ok', true, 'id', v_food.id, 'name', v_food.name, 'message', 'Added ' || v_food.name);
end;
$$;

-- "Which item is this?" on the scale: links a new barcode to an item you have.
create or replace function public.scale_link_barcode(p_token text, p_barcode text, p_food_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_scale public.scales;
  v_barcode text := regexp_replace(coalesce(p_barcode, ''), '\D', '', 'g');
  v_food public.foods;
begin
  select * into v_scale from public.scales where token_hash = public.scale_token_hash(p_token);
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Scale not connected');
  end if;
  if length(v_barcode) = 12 then
    v_barcode := '0' || v_barcode;
  end if;
  if length(v_barcode) < 8 then
    return jsonb_build_object('ok', false, 'message', 'Bad barcode');
  end if;
  update public.foods
  set linked_barcodes = array_append(linked_barcodes, v_barcode), updated_at = now()
  where user_id = v_scale.user_id and id = p_food_id
    and barcode is distinct from v_barcode and not (v_barcode = any(linked_barcodes))
  returning * into v_food;
  if not found then
    select * into v_food from public.foods where user_id = v_scale.user_id and id = p_food_id;
    if not found then
      return jsonb_build_object('ok', false, 'message', 'Item not found');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_food.id, 'name', v_food.name, 'message', 'Linked to ' || v_food.name);
end;
$$;

revoke all on function public.scale_add_item(text, text, text, numeric, numeric, numeric, numeric, numeric) from public;
grant execute on function public.scale_add_item(text, text, text, numeric, numeric, numeric, numeric, numeric) to anon, authenticated;
revoke all on function public.scale_link_barcode(text, text, uuid) from public;
grant execute on function public.scale_link_barcode(text, text, uuid) to anon, authenticated;
