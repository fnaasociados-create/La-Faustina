-- =====================================================================
-- Clientes: teléfono del cliente en las ventas en local (opcional), para
-- juntar en una sola ficha lo que compró cada uno por la web y en persona.
-- =====================================================================

alter table public.ventas_locales
  add column if not exists customer_phone text not null default '' check (length(customer_phone) <= 40);

-- Misma función que en 20261223000000_ventas_locales_gastos.sql, ahora guarda el teléfono.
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

  insert into public.ventas_locales (sold_on, channel, payment_method, customer, customer_phone, note, client_key, actor_email)
  values (
    v_date, v_channel, v_method,
    left(trim(coalesce(payload->>'customer', '')), 120),
    left(regexp_replace(coalesce(payload->>'customer_phone', ''), '[^0-9+() -]', '', 'g'), 40),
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

revoke execute on function public.admin_create_venta_local(jsonb) from public, anon;
grant execute on function public.admin_create_venta_local(jsonb) to authenticated;
