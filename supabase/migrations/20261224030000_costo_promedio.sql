-- =====================================================================
-- Costo promedio: el costo de cada producto es el promedio de TODO lo que
-- llegó de todos los proveedores (cantidad × costo de cada línea recibida,
-- con sus gastos extra y la parte del envío que le toca), y no el costo de
-- la última línea. Antes cada línea pisaba a la anterior.
-- Los combos recalculan su costo (suma de sus piezas) cuando cambia una pieza.
-- Solo cambia funciones; no borra ni modifica datos.
-- =====================================================================

-- Costo de un combo = suma de (cantidad × costo) de sus piezas.
create or replace function public.tc_recalc_combo_cost(p_combo uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost numeric;
  v_price integer;
begin
  select sum(ci.quantity * c.cost) into v_cost
    from public.combo_items ci
    join public.variant_costs c on c.variant_id = ci.item_variant_id
   where ci.combo_variant_id = p_combo;
  if v_cost is null then return null; end if;
  select price into v_price from public.product_variants where id = p_combo;
  insert into public.variant_costs (variant_id, cost, margin_pct, updated_at)
  values (
    p_combo, round(v_cost),
    case when v_cost > 0 and v_price is not null
      then least(10000, greatest(-100, round(((v_price - v_cost) / v_cost) * 100, 2))) end,
    now()
  )
  on conflict (variant_id) do update set cost = excluded.cost, margin_pct = excluded.margin_pct, updated_at = now();
  return round(v_cost);
end;
$$;

-- Costo promedio de un producto según todos los pedidos recibidos.
-- Cada línea cuenta: costo unitario + extras por unidad + su parte del
-- envío/gastos a prorratear de ese pedido (en proporción a su valor).
create or replace function public.tc_recalc_variant_cost(p_variant uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cost numeric;
  v_price integer;
  v_combo record;
begin
  with base as (
    select i.compra_id, sum(i.qty::numeric * i.unit_cost) as total
      from public.compra_items i
      join public.compras c on c.id = i.compra_id
     where c.status = 'recibido' and not i.skipped
     group by i.compra_id
  ), prorr as (
    select compra_id, sum(amount) as amount
      from public.compra_extras
     where mode = 'prorratear'
     group by compra_id
  ), lines as (
    select i.qty,
           i.unit_cost
           + coalesce((select sum((e->>'amount')::numeric) from jsonb_array_elements(i.extras) e), 0)
           + case when b.total > 0 then coalesce(p.amount, 0) * i.unit_cost / b.total else 0 end as landed
      from public.compra_items i
      join public.compras c on c.id = i.compra_id
      join base b on b.compra_id = i.compra_id
      left join prorr p on p.compra_id = i.compra_id
     where c.status = 'recibido' and not i.skipped and i.variant_id = p_variant
  )
  select sum(qty * landed) / nullif(sum(qty), 0) into v_cost from lines;
  if v_cost is null then return null; end if;

  select price into v_price from public.product_variants where id = p_variant;
  insert into public.variant_costs (variant_id, cost, margin_pct, updated_at)
  values (
    p_variant, round(v_cost),
    case when v_cost > 0 and v_price is not null
      then least(10000, greatest(-100, round(((v_price - v_cost) / v_cost) * 100, 2))) end,
    now()
  )
  on conflict (variant_id) do update set cost = excluded.cost, margin_pct = excluded.margin_pct, updated_at = now();

  for v_combo in select distinct combo_variant_id from public.combo_items where item_variant_id = p_variant loop
    perform public.tc_recalc_combo_cost(v_combo.combo_variant_id);
  end loop;
  return round(v_cost);
end;
$$;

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
  v_offer uuid;
  v_variant uuid;
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then raise exception 'NOT_FOUND: Pedido de compra inexistente.'; end if;
  if v_compra.status = 'recibido' then raise exception 'INVALID_ORDER: Este pedido ya se recibió y se sumó al stock.'; end if;

  for v_item in select * from public.compra_items where compra_id = p_compra and variant_id is not null and not skipped loop
    perform public.apply_stock_movement(
      v_item.variant_id, v_item.qty, 'compra', 'compra', p_compra,
      'compra:' || v_item.id, left('Compra: ' || v_compra.name, 300)
    );
    v_units := v_units + v_item.qty;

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

  -- Con el pedido ya recibido, cada producto toma el promedio de todo lo recibido.
  for v_variant in
    select distinct variant_id from public.compra_items
     where compra_id = p_compra and variant_id is not null and not skipped
  loop
    perform public.tc_recalc_variant_cost(v_variant);
  end loop;

  return v_units;
end;
$$;

revoke execute on function public.tc_recalc_variant_cost(uuid) from public, anon, authenticated;
revoke execute on function public.tc_recalc_combo_cost(uuid) from public, anon, authenticated;
revoke execute on function public.admin_receive_compra(uuid) from public, anon;
grant execute on function public.admin_receive_compra(uuid) to authenticated;
