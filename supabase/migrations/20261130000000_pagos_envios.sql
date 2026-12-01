-- =====================================================================
-- Pagos y envíos:
--  * Mercado Pago (Checkout Pro) además de transferencia.
--  * Envío por Correo Argentino (MiCorreo) con envío gratis desde un monto.
--  * Peso y medidas por variante (para cotizar el envío).
--  * Número de WhatsApp para recibir comprobantes de transferencia.
--
-- Clave del servidor: create_order y las funciones server_* solo las puede
-- usar el servidor de la tienda, que conoce SERVER_DB_KEY. Así nadie puede
-- crear un pedido con un costo de envío inventado llamando a la base directo.
--
-- DESPUÉS DE EJECUTAR ESTE ARCHIVO, cargar la clave (la misma que SERVER_DB_KEY):
--   update private.server_config set key_hash = encode(sha256(convert_to('PEGAR_LA_CLAVE', 'UTF8')), 'hex');
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;

create table if not exists private.server_config (
  id integer primary key default 1 check (id = 1),
  key_hash text not null default ''
);
insert into private.server_config (id) values (1) on conflict do nothing;
revoke all on private.server_config from public;

create or replace function public.tc_server_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(length(p_key), 0) >= 24
     and exists (
       select 1 from private.server_config c
        where c.key_hash <> ''
          and c.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex'))
$$;
revoke execute on function public.tc_server_ok(text) from public, anon, authenticated;

-- ---------- peso y medidas por variante ----------

alter table public.product_variants
  add column weight_g integer check (weight_g is null or weight_g between 1 and 50000),
  add column length_cm integer check (length_cm is null or length_cm between 1 and 200),
  add column width_cm integer check (width_cm is null or width_cm between 1 and 200),
  add column height_cm integer check (height_cm is null or height_cm between 1 and 200);

-- ---------- configuración nueva ----------

alter table public.store_settings
  -- Monto (en pesos, sin centavos) desde el que el envío es gratis. Vacío = nunca.
  add column free_shipping_min text not null default '100000',
  -- WhatsApp exclusivo para recibir comprobantes de transferencia.
  add column receipts_whatsapp text not null default '',
  -- Código postal desde donde se despacha (Brandsen).
  add column shipping_origin_cp text not null default '1980';

-- ---------- pedidos ----------

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('transferencia', 'mercadopago'));
alter table public.orders drop constraint if exists orders_shipping_method_check;
alter table public.orders add constraint orders_shipping_method_check
  check (shipping_method in ('retiro', 'envio_coordinar', 'correo'));

alter table public.orders
  add column shipping_service text,
  add column mp_payment_id text unique,
  add column shipping_imported_at timestamptz;

-- Monto de envío gratis en centavos (null = sin envío gratis).
create or replace function public.tc_free_shipping_min()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when trim(free_shipping_min) ~ '^\d{1,9}$' then trim(free_shipping_min)::integer * 100 end
    from public.store_settings where id = 1
$$;
revoke execute on function public.tc_free_shipping_min() from public, anon, authenticated;

drop function if exists public.create_order(jsonb);
create function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_method text := payload->>'shipping_method';
  v_payment text := coalesce(payload->>'payment_method', 'transferencia');
  v_shipping integer;
  v_free integer;
  v_subtotal integer := 0;
  v_line record;
  v_variant record;
  v_lines integer;
begin
  if not public.tc_server_ok(payload->>'server_key') then
    raise exception 'FORBIDDEN';
  end if;
  if coalesce(length(trim(payload->>'customer_name')), 0) < 3
     or coalesce(payload->>'customer_email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or coalesce(length(trim(payload->>'customer_phone')), 0) < 6 then
    raise exception 'INVALID_ORDER: Datos de contacto incompletos.';
  end if;
  if v_method is null or v_method not in ('retiro', 'correo') then
    raise exception 'INVALID_ORDER: Método de envío inválido.';
  end if;
  if v_payment not in ('transferencia', 'mercadopago') then
    raise exception 'INVALID_ORDER: Medio de pago inválido.';
  end if;
  if v_method = 'correo' and (
       coalesce(trim(payload->>'address_street'), '') = ''
    or coalesce(trim(payload->>'address_city'), '') = ''
    or coalesce(trim(payload->>'address_province'), '') = ''
    or coalesce(trim(payload->>'address_postal_code'), '') = '') then
    raise exception 'INVALID_ORDER: Falta la dirección de envío.';
  end if;
  if v_method = 'correo' then
    if coalesce(payload->>'shipping_cost', '') !~ '^\d{1,9}$' then
      raise exception 'INVALID_ORDER: Falta el costo de envío.';
    end if;
    v_shipping := (payload->>'shipping_cost')::integer;
  else
    v_shipping := 0;
  end if;

  select count(*) into v_lines from jsonb_array_elements(coalesce(payload->'items', '[]'::jsonb));
  if v_lines = 0 or v_lines > 30 then
    raise exception 'INVALID_ORDER: El carrito está vacío o tiene demasiados productos.';
  end if;

  insert into public.orders (
    shipping_method, payment_method, customer_name, customer_email, customer_phone, customer_dni,
    address_street, address_number, address_apartment, address_city, address_province, address_postal_code,
    notes, subtotal, shipping_cost, total, shipping_service
  ) values (
    v_method,
    v_payment,
    left(trim(payload->>'customer_name'), 120),
    lower(left(trim(payload->>'customer_email'), 160)),
    left(trim(payload->>'customer_phone'), 40),
    nullif(left(trim(payload->>'customer_dni'), 20), ''),
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_street'), 120), '') end,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_number'), 20), '') end,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_apartment'), 40), '') end,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_city'), 80), '') end,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_province'), 80), '') end,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'address_postal_code'), 10), '') end,
    nullif(left(trim(payload->>'notes'), 600), ''),
    0,
    v_shipping,
    0,
    case when v_method = 'retiro' then null else nullif(left(trim(payload->>'shipping_service'), 120), '') end
  ) returning * into v_order;

  for v_line in
    select (e->>'variant_id')::uuid as variant_id, sum((e->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(payload->'items') e
    group by 1
    order by 1
  loop
    if v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 20 then
      raise exception 'INVALID_ORDER: Cantidad inválida.';
    end if;

    select v.id, v.name, v.sku, v.price, v.stock, p.id as product_id, p.name as product_name
      into v_variant
      from public.product_variants v
      join public.products p on p.id = v.product_id
      left join public.categories c on c.id = p.category_id
     where v.id = v_line.variant_id and v.active and p.active and coalesce(c.active, true)
     for update of v;

    if not found then
      raise exception 'VARIANT_UNAVAILABLE';
    end if;
    if v_variant.stock < v_line.quantity then
      raise exception 'INSUFFICIENT_STOCK: % (%)', v_variant.product_name, v_variant.name;
    end if;

    perform public.apply_stock_movement(v_variant.id, -v_line.quantity, 'venta', 'order', v_order.id,
      'venta:' || v_order.id || ':' || v_variant.id, null);

    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_name, sku, unit_price, quantity, line_total)
    values (v_order.id, v_variant.product_id, v_variant.id, v_variant.product_name, v_variant.name, v_variant.sku,
            v_variant.price, v_line.quantity, v_variant.price * v_line.quantity);

    v_subtotal := v_subtotal + v_variant.price * v_line.quantity;
  end loop;

  -- El envío gratis se decide acá, con el subtotal real de la base.
  v_free := public.tc_free_shipping_min();
  if v_method = 'correo' and v_free is not null and v_subtotal >= v_free then
    v_shipping := 0;
  end if;

  update public.orders
     set subtotal = v_subtotal, shipping_cost = v_shipping, total = v_subtotal + v_shipping
   where id = v_order.id;
  insert into public.order_events (order_id, type, to_value) values (v_order.id, 'creado', 'nuevo');
  return jsonb_build_object('number', v_order.number, 'public_token', v_order.public_token);
end;
$$;
revoke execute on function public.create_order(jsonb) from public;
grant execute on function public.create_order(jsonb) to anon, authenticated;

-- ---------- funciones del servidor (protegidas con la clave) ----------

-- Datos completos de un pedido para cobrar con Mercado Pago y cargar el envío en MiCorreo.
create or replace function public.server_get_order(p_key text, p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.tc_server_ok(p_key) then raise exception 'FORBIDDEN'; end if;
  return (
    select jsonb_build_object(
      'id', o.id, 'number', o.number, 'public_token', o.public_token,
      'status', o.status, 'payment_status', o.payment_status, 'payment_method', o.payment_method,
      'shipping_method', o.shipping_method, 'shipping_service', o.shipping_service,
      'customer_name', o.customer_name, 'customer_email', o.customer_email, 'customer_phone', o.customer_phone,
      'customer_dni', o.customer_dni,
      'address_street', o.address_street, 'address_number', o.address_number, 'address_apartment', o.address_apartment,
      'address_city', o.address_city, 'address_province', o.address_province, 'address_postal_code', o.address_postal_code,
      'subtotal', o.subtotal, 'shipping_cost', o.shipping_cost, 'total', o.total,
      'mp_payment_id', o.mp_payment_id, 'shipping_imported_at', o.shipping_imported_at,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'product_name', i.product_name, 'variant_name', i.variant_name, 'sku', i.sku,
          'unit_price', i.unit_price, 'quantity', i.quantity, 'line_total', i.line_total,
          'weight_g', v.weight_g, 'length_cm', v.length_cm, 'width_cm', v.width_cm, 'height_cm', v.height_cm)
          order by i.product_name)
        from public.order_items i
        left join public.product_variants v on v.id = i.variant_id
        where i.order_id = o.id), '[]'::jsonb)
    )
    from public.orders o where o.public_token = p_token
  );
end;
$$;

-- Marca un pedido como pagado por Mercado Pago (después de consultar el pago a la API de MP).
-- Devuelve: 'ok' | 'ya_pagado' | 'cancelado' | 'monto' | 'no_encontrado'.
create or replace function public.server_mark_paid_mp(p_key text, p_token uuid, p_payment_id text, p_amount integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if not public.tc_server_ok(p_key) then raise exception 'FORBIDDEN'; end if;
  select * into v_order from public.orders where public_token = p_token for update;
  if not found then return 'no_encontrado'; end if;
  if v_order.payment_status = 'pagado' then return 'ya_pagado'; end if;
  if v_order.status = 'cancelado' then
    insert into public.order_events (order_id, type, note, actor_email)
    values (v_order.id, 'nota', 'Mercado Pago informó un pago aprobado (' || p_payment_id || ') de un pedido cancelado. Revisar y reembolsar si corresponde.', 'Mercado Pago');
    return 'cancelado';
  end if;
  if p_amount < v_order.total then
    insert into public.order_events (order_id, type, note, actor_email)
    values (v_order.id, 'nota', 'Pago de Mercado Pago (' || p_payment_id || ') por un monto menor al total. No se marcó como pagado.', 'Mercado Pago');
    return 'monto';
  end if;
  update public.orders
     set payment_status = 'pagado', payment_method = 'mercadopago', mp_payment_id = left(p_payment_id, 40)
   where id = v_order.id;
  insert into public.order_events (order_id, type, from_value, to_value, note, actor_email)
  values (v_order.id, 'pago', v_order.payment_status, 'pagado', 'Pago aprobado en Mercado Pago (operación ' || left(p_payment_id, 40) || ')', 'Mercado Pago');
  return 'ok';
end;
$$;

-- Deja una nota del sistema en el pedido (por ejemplo, resultado de cargar el envío en MiCorreo).
create or replace function public.server_note_order(p_key text, p_token uuid, p_note text, p_imported boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.tc_server_ok(p_key) then raise exception 'FORBIDDEN'; end if;
  select id into v_id from public.orders where public_token = p_token;
  if v_id is null then raise exception 'NOT_FOUND'; end if;
  if p_imported then
    update public.orders set shipping_imported_at = coalesce(shipping_imported_at, now()) where id = v_id;
  end if;
  insert into public.order_events (order_id, type, note, actor_email)
  values (v_id, 'nota', left(trim(p_note), 1000), 'sistema');
end;
$$;

revoke execute on function public.server_get_order(text, uuid) from public;
revoke execute on function public.server_mark_paid_mp(text, uuid, text, integer) from public;
revoke execute on function public.server_note_order(text, uuid, text, boolean) from public;
grant execute on function public.server_get_order(text, uuid) to anon, authenticated;
grant execute on function public.server_mark_paid_mp(text, uuid, text, integer) to anon, authenticated;
grant execute on function public.server_note_order(text, uuid, text, boolean) to anon, authenticated;

-- ---------- despacho: el envío por Correo también exige número de seguimiento ----------

create or replace function public.admin_dispatch_order(p_order_id uuid, p_carrier text, p_tracking text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_order public.orders;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_order.packed_at is null then
    raise exception 'INVALID_TRANSITION: Primero hay que armar y verificar el pedido.';
  end if;
  if v_order.status in ('cancelado', 'enviado', 'entregado') then
    raise exception 'INVALID_TRANSITION: El pedido ya está %.', v_order.status;
  end if;
  if v_order.shipping_method <> 'retiro' and coalesce(trim(p_tracking), '') = '' then
    raise exception 'INVALID_ORDER: Cargá el número de seguimiento del envío.';
  end if;
  update public.orders
     set status = 'enviado', dispatched_at = now(),
         carrier = nullif(left(trim(p_carrier), 60), ''), tracking_number = nullif(left(trim(p_tracking), 80), '')
   where id = p_order_id;
  insert into public.order_events (order_id, type, from_value, to_value, note, actor_id, actor_email)
  values (p_order_id, 'estado', v_order.status, 'enviado',
          case when v_order.shipping_method = 'retiro' then 'Listo para retirar'
               else 'Despachado' || coalesce(' por ' || nullif(trim(p_carrier), ''), '') || ' · seguimiento ' || trim(p_tracking) end,
          auth.uid(), public.tc_admin_email());
end;
$$;
