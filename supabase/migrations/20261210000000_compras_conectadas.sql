-- Compras conectadas: cada ítem es un producto nuestro y, cuando llega el
-- pedido, se suma al stock (una sola vez) y actualiza el costo.

alter table public.compra_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
create index if not exists compra_items_variant_idx on public.compra_items (variant_id);

alter table public.compras drop constraint if exists compras_status_check;
alter table public.compras add constraint compras_status_check check (status in ('armando', 'comprado', 'recibido'));
alter table public.compras add column if not exists received_at timestamptz;

-- Marca el pedido como recibido y suma al stock cada producto vinculado.
-- Devuelve las unidades sumadas. Idempotente: un pedido se recibe una sola vez.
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
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then raise exception 'NOT_FOUND: Pedido de compra inexistente.'; end if;
  if v_compra.status = 'recibido' then raise exception 'INVALID_ORDER: Este pedido ya se recibió y se sumó al stock.'; end if;

  for v_item in select * from public.compra_items where compra_id = p_compra and variant_id is not null loop
    perform public.apply_stock_movement(
      v_item.variant_id, v_item.qty, 'compra', 'compra', p_compra,
      'compra:' || v_item.id, left('Compra: ' || v_compra.name, 300)
    );
    v_units := v_units + v_item.qty;
    -- Costo nuevo; el precio de venta queda fijo y se recalcula el %.
    select price into v_price from public.product_variants where id = v_item.variant_id;
    insert into public.variant_costs (variant_id, cost, margin_pct, updated_at)
    values (
      v_item.variant_id, v_item.unit_cost,
      case when v_item.unit_cost > 0 and v_price is not null
        then least(10000, greatest(-100, round(((v_price - v_item.unit_cost)::numeric / v_item.unit_cost) * 100, 2))) end,
      now()
    )
    on conflict (variant_id) do update set cost = excluded.cost, margin_pct = excluded.margin_pct, updated_at = now();
  end loop;

  update public.compras set status = 'recibido', received_at = now(), updated_at = now() where id = p_compra;
  return v_units;
end;
$$;

revoke execute on function public.admin_receive_compra(uuid) from public, anon;
grant execute on function public.admin_receive_compra(uuid) to authenticated;
