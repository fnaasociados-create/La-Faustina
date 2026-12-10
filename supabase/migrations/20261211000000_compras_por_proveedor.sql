-- Compras por proveedor: pagos, entrega, ítems no pedidos y gastos extra
-- (por producto o del pedido, prorrateados o únicos). Solo socios del panel.

alter table public.compras
  add column if not exists supplier_id uuid references public.suppliers(id) on delete set null,
  add column if not exists supplier_name text not null default '' check (length(supplier_name) <= 120),
  add column if not exists supplier_phone text not null default '' check (length(supplier_phone) <= 40),
  add column if not exists delivery_method text check (delivery_method in ('retiro', 'envio')),
  add column if not exists expected_at date,
  add column if not exists shipped_at date,
  add column if not exists tracking text not null default '' check (length(tracking) <= 120);

alter table public.compra_items
  add column if not exists skipped boolean not null default false,
  add column if not exists skip_reason text not null default '' check (length(skip_reason) <= 300),
  -- Gastos extra POR UNIDAD de este producto, ej.: [{"label":"Grabado","amount":200000}]
  add column if not exists extras jsonb not null default '[]'::jsonb check (jsonb_typeof(extras) = 'array');

-- Gastos del pedido entero (envío, embalaje…): se prorratean entre los productos o quedan como gasto único.
create table if not exists public.compra_extras (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null references public.compras(id) on delete cascade,
  label text not null check (length(label) between 1 and 80),
  amount integer not null check (amount >= 0),
  mode text not null default 'prorratear' check (mode in ('prorratear', 'unico')),
  created_at timestamptz not null default now()
);
create index if not exists compra_extras_compra_idx on public.compra_extras (compra_id);

-- Pagos al proveedor (seña, saldo, etc.).
create table if not exists public.compra_pagos (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null references public.compras(id) on delete cascade,
  amount integer not null check (amount > 0),
  paid_at date not null default current_date,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists compra_pagos_compra_idx on public.compra_pagos (compra_id);

alter table public.compra_extras enable row level security;
alter table public.compra_pagos enable row level security;
revoke all on public.compra_extras, public.compra_pagos from anon;
grant select, insert, update, delete on public.compra_extras, public.compra_pagos to authenticated;
drop policy if exists compra_extras_admin on public.compra_extras;
create policy compra_extras_admin on public.compra_extras
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists compra_pagos_admin on public.compra_pagos;
create policy compra_pagos_admin on public.compra_pagos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Recibir: solo los productos pedidos; el costo final por unidad incluye sus
-- extras por unidad y su parte de los gastos prorrateados (según el valor).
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
  end loop;

  update public.compras set status = 'recibido', received_at = now(), updated_at = now() where id = p_compra;
  return v_units;
end;
$$;

revoke execute on function public.admin_receive_compra(uuid) from public, anon;
grant execute on function public.admin_receive_compra(uuid) to authenticated;
