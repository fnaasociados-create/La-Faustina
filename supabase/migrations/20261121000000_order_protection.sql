-- =====================================================================
-- Protección contra acaparamiento de stock:
--  1. Tope de pedidos impagos abiertos por cliente (email o teléfono).
--  2. Cancelación automática de pedidos impagos a las 48 h (devuelve stock).
-- =====================================================================

-- Pedidos impagos abiertos de un cliente (por email o por teléfono normalizado).
create or replace function public.tc_open_unpaid_orders(p_email text, p_phone text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.orders
   where payment_status = 'pendiente'
     and status not in ('cancelado', 'entregado')
     and (lower(customer_email) = lower(trim(p_email))
          or regexp_replace(customer_phone, '\D', '', 'g') = regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'))
$$;
revoke execute on function public.tc_open_unpaid_orders(text, text) from public, anon, authenticated;

-- Guarda: se ejecuta antes de insertar cualquier pedido (incluido create_order).
create or replace function public.tc_orders_limit_unpaid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.tc_open_unpaid_orders(new.customer_email, new.customer_phone) >= 3 then
    raise exception 'INVALID_ORDER: Ya tenés 3 pedidos pendientes de pago. Completá o cancelá alguno antes de hacer otro (escribinos si necesitás ayuda).';
  end if;
  return new;
end;
$$;
create trigger orders_limit_unpaid before insert on public.orders
  for each row execute function public.tc_orders_limit_unpaid();

-- Cancela pedidos impagos de más de p_hours horas y devuelve el stock al libro.
create or replace function public.cancel_expired_orders(p_hours integer default 48)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_item record;
  v_count integer := 0;
begin
  for v_order in
    select id, status from public.orders
     where payment_status = 'pendiente'
       and status = 'nuevo'
       and created_at < now() - make_interval(hours => p_hours)
     for update skip locked
  loop
    for v_item in select variant_id, quantity from public.order_items where order_id = v_order.id and variant_id is not null loop
      perform public.apply_stock_movement(v_item.variant_id, v_item.quantity, 'cancelacion', 'order', v_order.id,
        'cancelacion:' || v_order.id || ':' || v_item.variant_id, 'Vencido sin pago');
    end loop;
    update public.orders set status = 'cancelado' where id = v_order.id;
    insert into public.order_events (order_id, type, from_value, to_value, note, actor_email)
    values (v_order.id, 'estado', v_order.status, 'cancelado', 'Cancelado automáticamente: sin pago en ' || p_hours || ' h', 'sistema');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.cancel_expired_orders(integer) from public, anon, authenticated;
