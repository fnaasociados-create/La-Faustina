-- =====================================================================
-- Proveedores y comparación de costos.
-- Todo es PRIVADO: solo administradores (los costos nunca son públicos).
-- =====================================================================

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  contact_name text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  city text not null default '',
  province text not null default '',
  cuit text not null default '',
  payment_terms text not null default '',
  lead_time_days integer check (lead_time_days is null or lead_time_days between 0 and 365),
  min_order text not null default '',
  rating integer check (rating is null or rating between 1 and 5),
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create table public.supplier_offers (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  supplier_sku text,
  description text not null default '',
  cost integer not null check (cost >= 0),
  min_qty integer check (min_qty is null or min_qty >= 1),
  quality integer check (quality is null or quality between 1 and 5),
  lead_time_days integer check (lead_time_days is null or lead_time_days between 0 and 365),
  price_updated_at date not null default current_date,
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index supplier_offers_supplier_idx on public.supplier_offers (supplier_id);
create index supplier_offers_variant_idx on public.supplier_offers (variant_id);

create table public.supplier_price_history (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.supplier_offers (id) on delete cascade,
  cost integer not null,
  recorded_at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text
);
create index supplier_price_history_offer_idx on public.supplier_price_history (offer_id, recorded_at desc);

-- updated_at / updated_by de proveedores
create or replace function public.tc_suppliers_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
create trigger suppliers_touch before insert or update on public.suppliers
  for each row execute function public.tc_suppliers_touch();

-- Al cambiar el costo: fecha de actualización + registro en el historial.
create or replace function public.tc_offer_cost_date()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.cost is distinct from old.cost then
    new.price_updated_at := current_date;
  end if;
  return new;
end;
$$;
create trigger supplier_offers_cost_date before insert or update on public.supplier_offers
  for each row execute function public.tc_offer_cost_date();

create or replace function public.tc_offer_cost_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.cost is distinct from old.cost then
    insert into public.supplier_price_history (offer_id, cost, actor_id, actor_email)
    values (new.id, new.cost, auth.uid(), public.tc_admin_email());
  end if;
  return new;
end;
$$;
create trigger supplier_offers_cost_history after insert or update on public.supplier_offers
  for each row execute function public.tc_offer_cost_history();

-- RLS: solo administradores
alter table public.suppliers enable row level security;
alter table public.supplier_offers enable row level security;
alter table public.supplier_price_history enable row level security;

create policy "admins gestionan proveedores" on public.suppliers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins gestionan ofertas" on public.supplier_offers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins leen historial de costos" on public.supplier_price_history
  for select to authenticated using (public.is_admin());
-- El historial solo lo escribe el trigger (security definer).

revoke all on public.suppliers, public.supplier_offers, public.supplier_price_history from anon;
grant select, insert, update, delete on public.suppliers, public.supplier_offers to authenticated;
grant select on public.supplier_price_history to authenticated;
