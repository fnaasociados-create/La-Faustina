-- Costo y % de ganancia por producto/talle. PRIVADO: solo socios del panel.
-- Va en una tabla aparte porque product_variants la lee cualquiera (la tienda).
create table if not exists public.variant_costs (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  cost integer not null check (cost >= 0),
  margin_pct numeric(7,2) check (margin_pct is null or margin_pct between -100 and 10000),
  updated_at timestamptz not null default now()
);

alter table public.variant_costs enable row level security;
revoke all on public.variant_costs from anon;
grant select, insert, update, delete on public.variant_costs to authenticated;

drop policy if exists variant_costs_admin on public.variant_costs;
create policy variant_costs_admin on public.variant_costs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
