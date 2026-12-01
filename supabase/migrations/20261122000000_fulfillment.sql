-- =====================================================================
-- Depósito: etiquetas, armado verificado y despacho.
-- =====================================================================

alter table public.orders
  add column label_printed_at timestamptz,
  add column packed_at timestamptz,
  add column packed_by_email text,
  add column carrier text,
  add column tracking_number text,
  add column dispatched_at timestamptz;

-- Marca etiquetas como impresas (cola del depósito).
create or replace function public.admin_mark_labels_printed(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  update public.orders set label_printed_at = coalesce(label_printed_at, now()) where id = any(p_ids);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Pedido armado y verificado (después de escanear todos los productos).
create or replace function public.admin_mark_packed(p_order_id uuid)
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
  if v_order.payment_status <> 'pagado' then
    raise exception 'INVALID_TRANSITION: El pedido no está pagado: no se arma.';
  end if;
  if v_order.status in ('cancelado', 'enviado', 'entregado') then
    raise exception 'INVALID_TRANSITION: El pedido ya está %.', v_order.status;
  end if;
  update public.orders
     set packed_at = now(), packed_by_email = public.tc_admin_email(), status = 'preparando'
   where id = p_order_id;
  insert into public.order_events (order_id, type, from_value, to_value, note, actor_id, actor_email)
  values (p_order_id, 'estado', v_order.status, 'preparando', 'Armado y verificado con escáner', auth.uid(), public.tc_admin_email());
end;
$$;

-- Despacho (envío con seguimiento) o "listo para retirar".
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
  if v_order.shipping_method = 'envio_coordinar' and coalesce(trim(p_tracking), '') = '' then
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

revoke execute on function public.admin_mark_labels_printed(uuid[]) from public;
revoke execute on function public.admin_mark_packed(uuid) from public;
revoke execute on function public.admin_dispatch_order(uuid, text, text) from public;
grant execute on function public.admin_mark_labels_printed(uuid[]) to authenticated;
grant execute on function public.admin_mark_packed(uuid) to authenticated;
grant execute on function public.admin_dispatch_order(uuid, text, text) to authenticated;

-- El cliente ve su seguimiento en la página del pedido.
create or replace function public.get_public_order(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', o.number,
    'status', o.status,
    'payment_status', o.payment_status,
    'payment_method', o.payment_method,
    'shipping_method', o.shipping_method,
    'customer_name', o.customer_name,
    'address_city', o.address_city,
    'address_province', o.address_province,
    'subtotal', o.subtotal,
    'shipping_cost', o.shipping_cost,
    'total', o.total,
    'created_at', o.created_at,
    'carrier', o.carrier,
    'tracking_number', o.tracking_number,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', i.product_name, 'variant_name', i.variant_name,
        'unit_price', i.unit_price, 'quantity', i.quantity, 'line_total', i.line_total) order by i.product_name)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  where o.public_token = p_token
$$;
