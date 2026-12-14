-- open-macros v1.1: barcodes on foods.
-- Paste into Supabase: SQL Editor, New query, Run. Safe to run more than once.

alter table public.foods add column if not exists barcode text;

-- One food per barcode for each person.
create unique index if not exists foods_user_barcode_idx
  on public.foods (user_id, barcode)
  where barcode is not null;
