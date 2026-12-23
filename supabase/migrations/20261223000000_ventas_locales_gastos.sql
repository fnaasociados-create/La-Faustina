-- =====================================================================
-- Ventas en local (WhatsApp, Instagram, en persona), gastos y caja.
--
-- Lo que hasta ahora se anotaba en la planilla "Ventas y gastos":
--   * Venta rápida: productos del stock, cantidad, regalo, cómo se cobró.
--     Descuenta el stock en el libro de movimientos (igual que un pedido web).
--     Guarda el precio y el costo del momento, así la ganancia no cambia
--     aunque después cambien los precios.
--   * Gastos sueltos pagados con plata de La Faustina (bolsas, etc.).
--
-- PRIVADO: solo socios del panel (con verificación en dos pasos).
-- Importes en centavos. Fechas: día de Argentina.
-- =====================================================================

create sequence if not exists public.venta_local_number_seq start 1;

create table if not exists public.ventas_locales (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique default nextval('public.venta_local_number_seq'),
  sold_on date not null,
  channel text not null check (channel in ('local', 'whatsapp', 'instagram', 'otro')),
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'mercadopago', 'otro')),
  customer text not null default '' check (length(customer) <= 120),
  note text not null default '' check (length(note) <= 300),
  subtotal integer not null default 0 check (subtotal >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer not null default 0 check (total >= 0),
  cost_total integer not null default 0 check (cost_total >= 0),
  status text not null default 'registrada' check (status in ('registrada', 'anulada')),
  client_key text not null unique check (length(client_key) between 8 and 80),
  actor_email text,
  created_at timestamptz not null default now(),
  anulada_at timestamptz,
  anulada_motivo text not null default '' check (length(anulada_motivo) <= 300)
);
create index if not exists ventas_locales_sold_on_idx on public.ventas_locales (sold_on desc, number desc);

create table if not exists public.venta_local_items (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas_locales(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null check (length(product_name) between 1 and 200),
  qty integer not null check (qty between 1 and 1000),
  unit_price integer not null check (unit_price between 0 and 1000000000),
  is_gift boolean not null default false,
  -- Costo por unidad al momento de la venta. null = el producto no tenía costo cargado.
  unit_cost integer check (unit_cost is null or unit_cost >= 0),
  sort_order integer not null default 0
);
create index if not exists venta_local_items_venta_idx on public.venta_local_items (venta_id, sort_order);

create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null,
  detail text not null check (length(detail) between 1 and 160),
  amount integer not null check (amount > 0),
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'mercadopago', 'otro')),
  actor_email text,
  created_at timestamptz not null default now()
);
create index if not exists gastos_spent_on_idx on public.gastos (spent_on desc);

-- Quién cargó el gasto (lo pone la base, no el navegador).
create or replace function public.tc_gasto_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.actor_email := public.tc_admin_email();
  return new;
end;
$$;
drop trigger if exists gastos_actor on public.gastos;
create trigger gastos_actor before insert on public.gastos for each row execute function public.tc_gasto_actor();

-- Registra una venta en local y descuenta el stock, todo junto (si falta
-- stock de un producto no se guarda nada). Idempotente por client_key:
-- apretar dos veces "Registrar" no descuenta dos veces.
--
-- payload: { client_key, sold_on, channel, payment_method, customer, note, discount,
--            items: [{ variant_id, qty, unit_price, gift }] }
create or replace function public.admin_create_venta_local(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := left(trim(coalesce(payload->>'client_key', '')), 80);
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_date date;
  v_channel text := coalesce(nullif(payload->>'channel', ''), 'local');
  v_method text := coalesce(payload->>'payment_method', '');
  v_discount bigint;
  v_existing public.ventas_locales;
  v_id uuid;
  v_number integer;
  v_line jsonb;
  v_n integer := 0;
  v_qty integer;
  v_gift boolean;
  v_price bigint;
  v_cost integer;
  v_variant record;
  v_item uuid;
  v_subtotal bigint := 0;
  v_cost_total bigint := 0;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if length(v_key) < 8 then raise exception 'INVALID_ORDER: Falta la clave de la venta. Recargá la página.'; end if;

  select * into v_existing from public.ventas_locales where client_key = v_key;
  if found then
    return jsonb_build_object('id', v_existing.id, 'number', v_existing.number, 'total', v_existing.total, 'repeated', true);
  end if;

  begin
    v_date := coalesce(nullif(payload->>'sold_on', '')::date, v_today);
  exception when others then
    raise exception 'INVALID_ORDER: Fecha inválida.';
  end;
  if v_date > v_today + 1 or v_date < v_today - 3650 then raise exception 'INVALID_ORDER: Fecha inválida.'; end if;
  if v_channel not in ('local', 'whatsapp', 'instagram', 'otro') then raise exception 'INVALID_ORDER: Canal inválido.'; end if;
  if v_method not in ('efectivo', 'transferencia', 'mercadopago', 'otro') then raise exception 'INVALID_ORDER: Elegí cómo se cobró.'; end if;
  if jsonb_typeof(payload->'items') is distinct from 'array' or jsonb_array_length(payload->'items') = 0 then
    raise exception 'INVALID_ORDER: Agregá al menos un producto.';
  end if;
  if jsonb_array_length(payload->'items') > 50 then raise exception 'INVALID_ORDER: Máximo 50 productos por venta.'; end if;

  insert into public.ventas_locales (sold_on, channel, payment_method, customer, note, client_key, actor_email)
  values (
    v_date, v_channel, v_method,
    left(trim(coalesce(payload->>'customer', '')), 120),
    left(trim(coalesce(payload->>'note', '')), 300),
    v_key, public.tc_admin_email()
  )
  returning id, number into v_id, v_number;

  for v_line in select value from jsonb_array_elements(payload->'items') loop
    v_n := v_n + 1;
    begin
      v_qty := (v_line->>'qty')::integer;
      v_gift := coalesce((v_line->>'gift')::boolean, false);
      v_price := (v_line->>'unit_price')::bigint;
    exception when others then
      raise exception 'INVALID_ORDER: Revisá la cantidad y el precio del producto %.', v_n;
    end;
    if v_qty is null or v_qty < 1 or v_qty > 1000 then raise exception 'INVALID_ORDER: Cantidad inválida en el producto %.', v_n; end if;

    select v.id, v.price, v.name as vname, p.name as pname,
           (select count(*) from public.product_variants x where x.product_id = v.product_id) as nvar
      into v_variant
      from public.product_variants v join public.products p on p.id = v.product_id
     where v.id = (v_line->>'variant_id')::uuid;
    if not found then raise exception 'INVALID_ORDER: El producto % ya no existe.', v_n; end if;

    if v_gift then
      v_price := 0;
    elsif v_price is null then
      v_price := v_variant.price;
    end if;
    if v_price < 0 or v_price > 1000000000 then raise exception 'INVALID_ORDER: Precio inválido en el producto %.', v_n; end if;

    select c.cost into v_cost from public.variant_costs c where c.variant_id = v_variant.id;

    insert into public.venta_local_items (venta_id, variant_id, product_name, qty, unit_price, is_gift, unit_cost, sort_order)
    values (
      v_id, v_variant.id,
      left(v_variant.pname || case when v_variant.nvar > 1 then ' · ' || v_variant.vname else '' end, 200),
      v_qty, v_price, v_gift, v_cost, v_n
    )
    returning id into v_item;

    perform public.apply_stock_movement(
      v_variant.id, -v_qty, 'venta', 'venta_local', v_id, 'venta_local:' || v_item,
      left('Venta en local #' || v_number || case when v_gift then ' (regalo)' else '' end, 300)
    );

    v_subtotal := v_subtotal + v_qty * v_price;
    v_cost_total := v_cost_total + v_qty * coalesce(v_cost, 0);
  end loop;

  begin
    v_discount := coalesce(nullif(payload->>'discount', '')::bigint, 0);
  exception when others then
    raise exception 'INVALID_ORDER: Descuento inválido.';
  end;
  if v_discount < 0 or v_discount > v_subtotal then raise exception 'INVALID_ORDER: El descuento no puede ser mayor que la venta.'; end if;
  if v_subtotal > 2000000000 or v_cost_total > 2000000000 then raise exception 'INVALID_ORDER: El importe de la venta es demasiado grande.'; end if;

  update public.ventas_locales
     set subtotal = v_subtotal, discount = v_discount, total = v_subtotal - v_discount, cost_total = v_cost_total
   where id = v_id;

  return jsonb_build_object('id', v_id, 'number', v_number, 'total', v_subtotal - v_discount, 'repeated', false);
end;
$$;

-- Anula una venta en local: devuelve el stock (una sola vez) y la saca de la caja.
create or replace function public.admin_anular_venta_local(p_id uuid, p_motivo text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venta public.ventas_locales;
  v_item record;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_venta from public.ventas_locales where id = p_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_venta.status = 'anulada' then raise exception 'INVALID_TRANSITION: Esta venta ya está anulada.'; end if;

  for v_item in select * from public.venta_local_items where venta_id = p_id and variant_id is not null loop
    perform public.apply_stock_movement(
      v_item.variant_id, v_item.qty, 'cancelacion', 'venta_local', p_id, 'venta_local_anulada:' || v_item.id,
      left('Venta en local #' || v_venta.number || ' anulada', 300)
    );
  end loop;

  update public.ventas_locales
     set status = 'anulada', anulada_at = now(), anulada_motivo = left(trim(coalesce(p_motivo, '')), 300)
   where id = p_id;
end;
$$;

-- ---------- RLS ----------

alter table public.ventas_locales enable row level security;
alter table public.venta_local_items enable row level security;
alter table public.gastos enable row level security;

revoke all on public.ventas_locales, public.venta_local_items, public.gastos from anon;
-- Las ventas solo se crean y anulan con las funciones de arriba (que descuentan y devuelven stock).
revoke all on public.ventas_locales, public.venta_local_items from authenticated;
grant select on public.ventas_locales, public.venta_local_items to authenticated;
grant select, insert, delete on public.gastos to authenticated;

drop policy if exists ventas_locales_admin on public.ventas_locales;
create policy ventas_locales_admin on public.ventas_locales for select to authenticated using (public.is_admin());
drop policy if exists venta_local_items_admin on public.venta_local_items;
create policy venta_local_items_admin on public.venta_local_items for select to authenticated using (public.is_admin());
drop policy if exists gastos_admin on public.gastos;
create policy gastos_admin on public.gastos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke execute on function public.admin_create_venta_local(jsonb) from public, anon;
revoke execute on function public.admin_anular_venta_local(uuid, text) from public, anon;
revoke execute on function public.tc_gasto_actor() from public, anon, authenticated;
grant execute on function public.admin_create_venta_local(jsonb) to authenticated;
grant execute on function public.admin_anular_venta_local(uuid, text) to authenticated;
