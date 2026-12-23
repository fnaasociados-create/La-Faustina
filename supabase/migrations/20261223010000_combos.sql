-- =====================================================================
-- COMBOS: un producto que se arma con otros productos de la tienda.
-- El combo no tiene stock propio: su stock es cuántos combos se pueden
-- armar con lo que hay de cada pieza, y se recalcula solo.
-- Al venderse un combo se descuenta el stock de cada pieza (y al
-- cancelarse vuelve), siempre por el libro de movimientos.
-- Se puede correr más de una vez.
-- =====================================================================

create table if not exists public.combo_items (
  id uuid primary key default gen_random_uuid(),
  combo_variant_id uuid not null references public.product_variants (id) on delete cascade,
  item_variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity integer not null default 1 check (quantity between 1 and 20),
  created_at timestamptz not null default now(),
  unique (combo_variant_id, item_variant_id),
  check (combo_variant_id <> item_variant_id)
);
create index if not exists combo_items_item_idx on public.combo_items (item_variant_id);

alter table public.combo_items enable row level security;
revoke all on public.combo_items from anon;
grant select, insert, update, delete on public.combo_items to authenticated;
drop policy if exists combo_items_admin on public.combo_items;
create policy combo_items_admin on public.combo_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Cuántos combos se pueden armar hoy (null si la variante no es un combo).
create or replace function public.tc_combo_stock(p_variant uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select min(v.stock / ci.quantity)::integer
    from public.combo_items ci
    join public.product_variants v on v.id = ci.item_variant_id
   where ci.combo_variant_id = p_variant
$$;
revoke execute on function public.tc_combo_stock(uuid) from public, anon, authenticated;

-- Un combo no puede llevar otro combo adentro, ni ser pieza de otro combo.
create or replace function public.tc_combo_items_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.combo_items where combo_variant_id = new.item_variant_id) then
    raise exception 'INVALID_ORDER: Un combo no puede llevar otro combo adentro.';
  end if;
  if exists (select 1 from public.combo_items where item_variant_id = new.combo_variant_id) then
    raise exception 'INVALID_ORDER: Este producto ya es pieza de otro combo, así que no puede ser un combo.';
  end if;
  return new;
end;
$$;
drop trigger if exists combo_items_check on public.combo_items;
create trigger combo_items_check before insert or update on public.combo_items
  for each row execute function public.tc_combo_items_check();

-- Al cambiar las piezas, se recalcula el stock del combo.
create or replace function public.tc_combo_items_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    if exists (select 1 from public.combo_items where combo_variant_id = old.combo_variant_id) then
      update public.product_variants set stock = stock where id = old.combo_variant_id;
    else
      -- Ya no es combo: queda sin stock hasta que lo carguen a mano.
      perform set_config('tc.ledger', 'on', true);
      update public.product_variants set stock = 0 where id = old.combo_variant_id;
      perform set_config('tc.ledger', 'off', true);
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update public.product_variants set stock = stock where id = new.combo_variant_id;
  end if;
  return null;
end;
$$;
drop trigger if exists combo_items_touch on public.combo_items;
create trigger combo_items_touch after insert or update or delete on public.combo_items
  for each row execute function public.tc_combo_items_touch();

-- El stock de un combo siempre es el calculado: lo que se escriba a mano se ignora.
create or replace function public.tc_combo_stock_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
begin
  v_stock := public.tc_combo_stock(new.id);
  if v_stock is not null then
    new.stock := v_stock;
  end if;
  return new;
end;
$$;
drop trigger if exists product_variants_combo_guard on public.product_variants;
create trigger product_variants_combo_guard before update of stock on public.product_variants
  for each row execute function public.tc_combo_stock_guard();

-- Cuando cambia el stock de una pieza, se recalculan los combos que la usan.
create or replace function public.tc_combo_stock_cascade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stock is distinct from old.stock then
    update public.product_variants v set stock = v.stock
      from public.combo_items ci
     where ci.item_variant_id = new.id and v.id = ci.combo_variant_id;
  end if;
  return null;
end;
$$;
drop trigger if exists product_variants_combo_cascade on public.product_variants;
create trigger product_variants_combo_cascade after update of stock on public.product_variants
  for each row execute function public.tc_combo_stock_cascade();

-- El libro registra los movimientos de las piezas; el combo no lleva movimientos propios.
create or replace function public.tc_variant_stock_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.stock > 0 then
      insert into public.stock_movements (variant_id, qty, kind, note, stock_after, idempotency_key, actor_id, actor_email)
      values (new.id, new.stock, 'inicial', 'Stock inicial', new.stock, 'inicial:' || new.id, auth.uid(), public.tc_admin_email());
    end if;
  elsif new.stock is distinct from old.stock
        and coalesce(current_setting('tc.ledger', true), 'off') <> 'on'
        and not exists (select 1 from public.combo_items where combo_variant_id = new.id) then
    insert into public.stock_movements (variant_id, qty, kind, note, stock_after, idempotency_key, actor_id, actor_email)
    values (new.id, new.stock - old.stock, 'ajuste', 'Edición manual de stock', new.stock, 'ajuste:' || gen_random_uuid(), auth.uid(), public.tc_admin_email());
  end if;
  return new;
end;
$$;

-- Única vía "oficial" para cambiar stock. Si la variante es un combo,
-- el movimiento se aplica a cada pieza (cantidad × piezas por combo).
create or replace function public.apply_stock_movement(
  p_variant uuid, p_qty integer, p_kind text, p_ref_type text, p_ref_id uuid, p_key text, p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
  v_name text;
  v_piece record;
begin
  if exists (select 1 from public.combo_items where combo_variant_id = p_variant) then
    select p.name into v_name
      from public.product_variants v join public.products p on p.id = v.product_id
     where v.id = p_variant;
    for v_piece in
      select item_variant_id, quantity from public.combo_items
       where combo_variant_id = p_variant
       order by item_variant_id
    loop
      perform public.apply_stock_movement(
        v_piece.item_variant_id, p_qty * v_piece.quantity, p_kind, p_ref_type, p_ref_id,
        p_key || ':pieza:' || v_piece.item_variant_id,
        left(concat_ws(' · ', 'Combo: ' || v_name, nullif(trim(p_note), '')), 300));
    end loop;
    select stock into v_stock from public.product_variants where id = p_variant;
    return v_stock;
  end if;

  if exists (select 1 from public.stock_movements where idempotency_key = p_key) then
    select stock into v_stock from public.product_variants where id = p_variant;
    return v_stock; -- ya aplicado: no se descuenta dos veces
  end if;

  select v.stock, p.name || ' (' || v.name || ')' into v_stock, v_name
    from public.product_variants v join public.products p on p.id = v.product_id
   where v.id = p_variant
   for update of v;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_stock + p_qty < 0 then
    raise exception 'INSUFFICIENT_STOCK: %', v_name;
  end if;

  perform set_config('tc.ledger', 'on', true);
  update public.product_variants set stock = stock + p_qty where id = p_variant;
  perform set_config('tc.ledger', 'off', true);

  insert into public.stock_movements (variant_id, qty, kind, ref_type, ref_id, note, stock_after, idempotency_key, actor_id, actor_email)
  values (p_variant, p_qty, p_kind, p_ref_type, p_ref_id, p_note, v_stock + p_qty, p_key, auth.uid(), public.tc_admin_email());
  return v_stock + p_qty;
end;
$$;
revoke execute on function public.apply_stock_movement(uuid, integer, text, text, uuid, text, text) from public, anon, authenticated;

-- Ajuste manual: en un combo no tiene sentido (se ajusta cada pieza).
create or replace function public.admin_adjust_stock(p_variant uuid, p_qty integer, p_note text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if exists (select 1 from public.combo_items where combo_variant_id = p_variant) then
    raise exception 'INVALID_ORDER: Un combo no tiene stock propio: ajustá el stock de cada pieza.';
  end if;
  if p_qty = 0 then raise exception 'INVALID_ORDER: La cantidad no puede ser cero.'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'INVALID_ORDER: Indicá el motivo del ajuste.'; end if;
  return public.apply_stock_movement(p_variant, p_qty, 'ajuste', null, null, 'ajuste:' || gen_random_uuid(), left(trim(p_note), 300));
end;
$$;
