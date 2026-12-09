-- Compras simples: "carrito" de lo que queremos comprar, con costo y precio de venta.
-- PRIVADO: solo socios del panel (con 2FA).
create table if not exists public.compras (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  status text not null default 'armando' check (status in ('armando', 'comprado')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.compra_items (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null references public.compras(id) on delete cascade,
  product_name text not null check (length(product_name) between 1 and 160),
  supplier_name text not null default '' check (length(supplier_name) <= 120),
  supplier_phone text not null default '' check (length(supplier_phone) <= 40),
  qty integer not null check (qty between 1 and 100000),
  unit_cost integer not null check (unit_cost >= 0),
  sale_price integer check (sale_price is null or sale_price >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists compra_items_compra_idx on public.compra_items (compra_id, sort_order);

alter table public.compras enable row level security;
alter table public.compra_items enable row level security;
revoke all on public.compras, public.compra_items from anon;
grant select, insert, update, delete on public.compras, public.compra_items to authenticated;

drop policy if exists compras_admin on public.compras;
create policy compras_admin on public.compras
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists compra_items_admin on public.compra_items;
create policy compra_items_admin on public.compra_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
