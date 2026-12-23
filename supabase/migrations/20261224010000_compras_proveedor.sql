-- =====================================================================
-- Compras conectadas con cada proveedor: cuando llega un pedido, el precio
-- que nos cobró ese proveedor queda en su opción del producto (con la fecha
-- de la última compra). Así cada producto guarda el costo de cada proveedor.
-- Solo agrega una columna y actualiza una función; no borra datos.
-- =====================================================================

alter table public.supplier_offers
  add column if not exists last_bought_at date;

create or replace function public.admin_receive_compra(p_compra uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_compra public.compras;
  v_item record;
  v_units integer := 0;
  v_price integer;
  v_base_total numeric;
  v_prorr numeric;
  v_extra_unit numeric;
  v_cost integer;
  v_offer uuid;
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then raise exception 'NOT_FOUND: Pedido de compra inexistente.'; end if;
  if v_compra.status = 'recibido' then raise exception 'INVALID_ORDER: Este pedido ya se recibió y se sumó al stock.'; end if;

  select coalesce(sum(qty::numeric * unit_cost), 0) into v_base_total
    from public.compra_items where compra_id = p_compra and not skipped;
  select coalesce(sum(amount), 0) into v_prorr
    from public.compra_extras where compra_id = p_compra and mode = 'prorratear';

  for v_item in select * from public.compra_items where compra_id = p_compra and variant_id is not null and not skipped loop
    select coalesce(sum((e->>'amount')::numeric), 0) into v_extra_unit from jsonb_array_elements(v_item.extras) e;
    v_cost := round(
      v_item.unit_cost + v_extra_unit
      + case when v_base_total > 0 then v_prorr * (v_item.qty * v_item.unit_cost) / v_base_total / v_item.qty else 0 end
    );
    perform public.apply_stock_movement(
      v_item.variant_id, v_item.qty, 'compra', 'compra', p_compra,
      'compra:' || v_item.id, left('Compra: ' || v_compra.name, 300)
    );
    v_units := v_units + v_item.qty;
    select price into v_price from public.product_variants where id = v_item.variant_id;
    insert into public.variant_costs (variant_id, cost, margin_pct, updated_at)
    values (
      v_item.variant_id, v_cost,
      case when v_cost > 0 and v_price is not null
        then least(10000, greatest(-100, round(((v_price - v_cost)::numeric / v_cost) * 100, 2))) end,
      now()
    )
    on conflict (variant_id) do update set cost = excluded.cost, margin_pct = excluded.margin_pct, updated_at = now();

    -- El precio de ESE proveedor queda guardado en su opción del producto
    -- (sin los gastos extra, que dependen de cada pedido). Si no existía, se crea.
    if v_compra.supplier_id is not null then
      select o.id into v_offer
        from public.supplier_offers o
       where o.supplier_id = v_compra.supplier_id and o.variant_id = v_item.variant_id
       order by o.active desc, o.created_at desc
       limit 1;
      if v_offer is not null then
        update public.supplier_offers
           set cost = v_item.unit_cost, active = true, last_bought_at = v_today
         where id = v_offer;
      else
        insert into public.supplier_offers (supplier_id, variant_id, description, cost, active, last_bought_at)
        values (v_compra.supplier_id, v_item.variant_id, left(v_item.product_name, 300), v_item.unit_cost, true, v_today);
      end if;
      v_offer := null;
    end if;
  end loop;

  update public.compras set status = 'recibido', received_at = now(), updated_at = now() where id = p_compra;
  return v_units;
end;
$$;

revoke execute on function public.admin_receive_compra(uuid) from public, anon;
grant execute on function public.admin_receive_compra(uuid) to authenticated;
