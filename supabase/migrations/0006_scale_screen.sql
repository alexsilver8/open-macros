-- open-macros v1.5: the scale's touchscreen.
-- Paste into Supabase: SQL Editor, New query, Run. Safe to run more than once.
--
-- The scale now has its own screens: today's rings, a food log and the pantry.
-- It keeps everything on its own microSD card, and with a subscription it
-- syncs with your account through these functions.

-- Everything the scale's screens show, in one go: your targets, every food
-- with what's left in stock, and what you've logged since `p_since`
-- (the start of the scale's day).
create or replace function public.scale_snapshot(p_token text, p_since timestamptz)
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

  return jsonb_build_object(
    'ok', true,
    'message', '',
    'targets', (
      select jsonb_build_object('kcal', t.kcal, 'protein', t.protein, 'carbs', t.carbs, 'fat', t.fat)
      from public.targets t where t.user_id = v_scale.user_id
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id,
        'name', f.name,
        'unit', f.unit,
        'pieceName', f.piece_name,
        'pieceGrams', f.piece_grams,
        'kcal', f.kcal, 'protein', f.protein, 'carbs', f.carbs, 'fat', f.fat,
        'barcodes', to_jsonb(array_remove(array_prepend(f.barcode, f.linked_barcodes), null)),
        'packSize', f.pack_size,
        'keepAtLeast', f.keep_at_least,
        'left', stock.left_total,
        'nextExpiry', stock.next_expiry
      ) order by uses.n desc, f.name)
      from public.foods f
      cross join lateral (
        select count(*) as n
        from public.entries e, jsonb_array_elements(e.items) as item
        where e.user_id = v_scale.user_id
          and e.eaten_at > now() - interval '60 days'
          and item ->> 'foodId' = f.id::text
      ) uses
      cross join lateral (
        select
          coalesce(sum(greatest(0, p.amount_start - coalesce(u.used, 0))), 0) as left_total,
          min(p.expires_on) filter (where p.amount_start - coalesce(u.used, 0) > 0) as next_expiry
        from public.stock_packs p
        left join lateral (select sum(x.amount) as used from public.stock_uses x where x.pack_id = p.id) u on true
        where p.user_id = v_scale.user_id and p.food_id = f.id and p.binned_at is null
      ) stock
      where f.user_id = v_scale.user_id
    ), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'eatenAt', e.eaten_at, 'name', e.name, 'items', e.items) order by e.eaten_at)
      from public.entries e
      where e.user_id = v_scale.user_id and e.eaten_at >= coalesce(p_since, now() - interval '1 day')
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.scale_snapshot(text, timestamptz) from public;
grant execute on function public.scale_snapshot(text, timestamptz) to anon, authenticated;

-- Adding an item on the scale can now count it in pieces, like eggs.
drop function if exists public.scale_add_item(text, text, text, numeric, numeric, numeric, numeric, numeric);
create or replace function public.scale_add_item(
  p_token text, p_name text, p_barcode text default null,
  p_kcal numeric default 0, p_protein numeric default 0, p_carbs numeric default 0, p_fat numeric default 0,
  p_pack_size numeric default null, p_unit text default 'g', p_piece_grams numeric default null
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
  v_unit text := case when p_unit = 'piece' then 'piece' else 'g' end;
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

  if v_barcode is not null then
    select * into v_food from public.foods
    where user_id = v_scale.user_id and (barcode = v_barcode or v_barcode = any(linked_barcodes))
    limit 1;
    if found then
      return jsonb_build_object('ok', true, 'id', v_food.id, 'name', v_food.name, 'message', 'Already added');
    end if;
  end if;

  insert into public.foods (user_id, name, unit, piece_name, piece_grams, kcal, protein, carbs, fat, barcode, pack_size, on_scale)
  values (
    v_scale.user_id, v_name, v_unit,
    case when v_unit = 'piece' then lower(v_name) end,
    case when v_unit = 'piece' and p_piece_grams > 0 then p_piece_grams end,
    greatest(coalesce(p_kcal, 0), 0), greatest(coalesce(p_protein, 0), 0),
    greatest(coalesce(p_carbs, 0), 0), greatest(coalesce(p_fat, 0), 0),
    v_barcode, case when p_pack_size > 0 then p_pack_size end, v_barcode is null
  )
  returning * into v_food;
  return jsonb_build_object('ok', true, 'id', v_food.id, 'name', v_food.name, 'message', 'Added ' || v_food.name);
end;
$$;

revoke all on function public.scale_add_item(text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric) from public;
grant execute on function public.scale_add_item(text, text, text, numeric, numeric, numeric, numeric, numeric, text, numeric) to anon, authenticated;

-- "Undo last entry" on the scale: removes an entry it logged in the last day.
-- Its stock uses go with it, which puts the stock back.
create or replace function public.scale_undo(p_token text, p_entry_id uuid)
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
  delete from public.entries
  where id = p_entry_id and user_id = v_scale.user_id and created_at > now() - interval '1 day';
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Undo it in the app');
  end if;
  return jsonb_build_object('ok', true, 'message', 'Removed');
end;
$$;

revoke all on function public.scale_undo(text, uuid) from public;
grant execute on function public.scale_undo(text, uuid) to anon, authenticated;

-- Use now also answers with the entry it logged, so the scale can undo it.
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
    'left', round(v_left),
    'entryId', v_entry_id
  );
end;
$$;

revoke all on function public.scale_event(text, text, text, numeric, uuid) from public;
grant execute on function public.scale_event(text, text, text, numeric, uuid) to anon, authenticated;
