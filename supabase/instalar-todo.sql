-- La Faustina: base de datos completa (todas las migraciones + categorías).
-- Pegar entero en Supabase > SQL Editor > New query > Run. Se ejecuta una sola vez.


-- ===================== 20261118000000_init.sql =====================
-- =====================================================================
-- Tienda Criolla — esquema inicial
-- Importes en centavos (integer). Fechas en timestamptz.
-- Seguridad: RLS en todas las tablas. El público solo lee catálogo activo.
-- Los pedidos se crean exclusivamente con la función create_order().
-- =====================================================================

-- ---------- utilidades ----------

-- Normaliza texto para búsqueda (minúsculas, sin tildes). Debe coincidir con normalizeSearch() en src/lib/format.ts
create or replace function public.tc_normalize(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(
    translate(lower(coalesce(t, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio'),
    '\s+', ' ', 'g'))
$$;

create or replace function public.tc_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- administradores ----------

create table public.admin_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null,
  created_at timestamptz not null default now()
);

alter table public.admin_profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid())
$$;

create policy "admins leen administradores" on public.admin_profiles
  for select to authenticated using (public.is_admin());
-- Alta/baja de administradores: solo desde el SQL editor de Supabase (ver supabase/admins.example.sql).

-- ---------- catálogo ----------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 1 and 80),
  description text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(name) between 1 and 140),
  description text not null default '',
  category_id uuid references public.categories (id) on delete set null,
  active boolean not null default true,
  featured boolean not null default false,
  is_demo boolean not null default false,
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index products_category_idx on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  sku text unique,
  price integer not null check (price >= 0),
  compare_at_price integer check (compare_at_price is null or compare_at_price >= 0),
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  path text not null,
  alt text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id);

-- search_text = nombre + descripción + categoría, normalizado
create or replace function public.tc_products_search_text()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cat_name text;
begin
  select name into cat_name from public.categories where id = new.category_id;
  new.search_text := public.tc_normalize(new.name || ' ' || new.description || ' ' || coalesce(cat_name, ''));
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger products_search_text
  before insert or update on public.products
  for each row execute function public.tc_products_search_text();

create trigger product_variants_touch
  before update on public.product_variants
  for each row execute function public.tc_touch_updated_at();

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;

create policy "catalogo publico: categorias" on public.categories
  for select to anon, authenticated using (active or public.is_admin());
create policy "admins gestionan categorias" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "catalogo publico: productos" on public.products
  for select to anon, authenticated using (active or public.is_admin());
create policy "admins gestionan productos" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "catalogo publico: variantes" on public.product_variants
  for select to anon, authenticated using (
    public.is_admin()
    or (active and exists (select 1 from public.products p where p.id = product_id and p.active))
  );
create policy "admins gestionan variantes" on public.product_variants
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "catalogo publico: imagenes" on public.product_images
  for select to anon, authenticated using (
    public.is_admin() or exists (select 1 from public.products p where p.id = product_id and p.active)
  );
create policy "admins gestionan imagenes" on public.product_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- configuración de la tienda (fila única) ----------

create table public.store_settings (
  id integer primary key default 1 check (id = 1),
  transfer_bank text not null default '',
  transfer_holder text not null default '',
  transfer_cuit text not null default '',
  transfer_cbu text not null default '',
  transfer_alias text not null default '',
  transfer_instructions text not null default '',
  contact_email text not null default '',
  contact_whatsapp text not null default '',
  pickup_address text not null default '',
  pickup_hours text not null default '',
  business_legal_name text not null default '',
  business_cuit text not null default '',
  business_address text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.store_settings (id) values (1);

alter table public.store_settings enable row level security;
-- Los datos de transferencia y contacto se muestran públicamente en la tienda.
create policy "configuracion publica" on public.store_settings
  for select to anon, authenticated using (true);
create policy "admins editan configuracion" on public.store_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- pedidos ----------

create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique default nextval('public.order_number_seq'),
  public_token uuid not null unique default gen_random_uuid(),
  status text not null default 'nuevo'
    check (status in ('nuevo', 'confirmado', 'preparando', 'enviado', 'entregado', 'cancelado')),
  payment_status text not null default 'pendiente'
    check (payment_status in ('pendiente', 'pagado', 'reembolsado')),
  payment_method text not null default 'transferencia' check (payment_method in ('transferencia')),
  shipping_method text not null check (shipping_method in ('retiro', 'envio_coordinar')),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  customer_dni text,
  address_street text,
  address_number text,
  address_apartment text,
  address_city text,
  address_province text,
  address_postal_code text,
  notes text,
  subtotal integer not null check (subtotal >= 0),
  shipping_cost integer check (shipping_cost is null or shipping_cost >= 0),
  total integer not null check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name text not null,
  variant_name text not null,
  sku text,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  type text not null check (type in ('creado', 'estado', 'pago', 'nota')),
  from_value text,
  to_value text,
  note text,
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create trigger orders_touch
  before update on public.orders
  for each row execute function public.tc_touch_updated_at();

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;

-- Sin políticas para anon: el público no puede leer ni escribir pedidos directamente.
create policy "admins leen pedidos" on public.orders
  for select to authenticated using (public.is_admin());
create policy "admins leen items" on public.order_items
  for select to authenticated using (public.is_admin());
create policy "admins leen eventos" on public.order_events
  for select to authenticated using (public.is_admin());
-- Los cambios de estado/pago se hacen con funciones (dejan registro en order_events).

-- ---------- crear pedido (checkout público) ----------
-- Recalcula precios desde la base, valida y reserva stock en una sola transacción.
-- Errores: 'VARIANT_UNAVAILABLE', 'INSUFFICIENT_STOCK: <producto>', 'INVALID_ORDER: <detalle>'

create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_method text := payload->>'shipping_method';
  v_subtotal integer := 0;
  v_line record;
  v_variant record;
  v_lines integer;
begin
  -- Validaciones básicas (la app valida en detalle con zod antes de llamar).
  if coalesce(length(trim(payload->>'customer_name')), 0) < 3
     or coalesce(payload->>'customer_email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or coalesce(length(trim(payload->>'customer_phone')), 0) < 6 then
    raise exception 'INVALID_ORDER: Datos de contacto incompletos.';
  end if;
  if v_method is null or v_method not in ('retiro', 'envio_coordinar') then
    raise exception 'INVALID_ORDER: Método de envío inválido.';
  end if;
  if v_method = 'envio_coordinar' and (
       coalesce(trim(payload->>'address_street'), '') = ''
    or coalesce(trim(payload->>'address_city'), '') = ''
    or coalesce(trim(payload->>'address_province'), '') = ''
    or coalesce(trim(payload->>'address_postal_code'), '') = '') then
    raise exception 'INVALID_ORDER: Falta la dirección de envío.';
  end if;

  select count(*) into v_lines from jsonb_array_elements(coalesce(payload->'items', '[]'::jsonb));
  if v_lines = 0 or v_lines > 30 then
    raise exception 'INVALID_ORDER: El carrito está vacío o tiene demasiados productos.';
  end if;

  insert into public.orders (
    shipping_method, customer_name, customer_email, customer_phone, customer_dni,
    address_street, address_number, address_apartment, address_city, address_province, address_postal_code,
    notes, subtotal, shipping_cost, total
  ) values (
    v_method,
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
    case when v_method = 'retiro' then 0 else null end,
    0
  ) returning * into v_order;

  -- Líneas agrupadas por variante y ordenadas (evita bloqueos cruzados).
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

    update public.product_variants set stock = stock - v_line.quantity where id = v_variant.id;

    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_name, sku, unit_price, quantity, line_total)
    values (v_order.id, v_variant.product_id, v_variant.id, v_variant.product_name, v_variant.name, v_variant.sku,
            v_variant.price, v_line.quantity, v_variant.price * v_line.quantity);

    v_subtotal := v_subtotal + v_variant.price * v_line.quantity;
  end loop;

  update public.orders set subtotal = v_subtotal, total = v_subtotal where id = v_order.id;

  insert into public.order_events (order_id, type, to_value) values (v_order.id, 'creado', 'nuevo');

  return jsonb_build_object('number', v_order.number, 'public_token', v_order.public_token);
end;
$$;

-- ---------- consulta pública de un pedido por token ----------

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
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', i.product_name, 'variant_name', i.variant_name,
        'unit_price', i.unit_price, 'quantity', i.quantity, 'line_total', i.line_total) order by i.product_name)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  where o.public_token = p_token
$$;

-- ---------- operaciones del panel sobre pedidos ----------

create or replace function public.tc_admin_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select email from public.admin_profiles where user_id = auth.uid()
$$;

create or replace function public.admin_update_order_status(p_order_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if p_status not in ('nuevo', 'confirmado', 'preparando', 'enviado', 'entregado', 'cancelado') then
    raise exception 'INVALID_TRANSITION: Estado inválido.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_order.status = p_status then
    raise exception 'INVALID_TRANSITION: El pedido ya tiene ese estado.';
  end if;
  if v_order.status = 'cancelado' then
    raise exception 'INVALID_TRANSITION: Un pedido cancelado no puede cambiar de estado.';
  end if;

  if p_status = 'cancelado' then
    -- Devolver el stock reservado.
    update public.product_variants v
       set stock = v.stock + i.quantity
      from public.order_items i
     where i.order_id = p_order_id and i.variant_id = v.id;
  end if;

  update public.orders set status = p_status where id = p_order_id;

  insert into public.order_events (order_id, type, from_value, to_value, note, actor_id, actor_email)
  values (p_order_id, 'estado', v_order.status, p_status, nullif(trim(p_note), ''), auth.uid(), public.tc_admin_email());
end;
$$;

create or replace function public.admin_set_payment_status(p_order_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if p_status not in ('pendiente', 'pagado', 'reembolsado') then
    raise exception 'INVALID_TRANSITION: Estado de pago inválido.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_order.payment_status = p_status then
    raise exception 'INVALID_TRANSITION: El pago ya tiene ese estado.';
  end if;
  if v_order.status = 'cancelado' and p_status = 'pagado' then
    raise exception 'INVALID_TRANSITION: No se puede marcar como pagado un pedido cancelado.';
  end if;

  update public.orders set payment_status = p_status where id = p_order_id;

  insert into public.order_events (order_id, type, from_value, to_value, note, actor_id, actor_email)
  values (p_order_id, 'pago', v_order.payment_status, p_status, nullif(trim(p_note), ''), auth.uid(), public.tc_admin_email());
end;
$$;

create or replace function public.admin_add_order_note(p_order_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'INVALID_ORDER: La nota está vacía.';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'NOT_FOUND';
  end if;
  insert into public.order_events (order_id, type, note, actor_id, actor_email)
  values (p_order_id, 'nota', left(trim(p_note), 1000), auth.uid(), public.tc_admin_email());
end;
$$;

-- ---------- permisos de ejecución ----------

revoke execute on function public.create_order(jsonb) from public;
revoke execute on function public.get_public_order(uuid) from public;
revoke execute on function public.admin_update_order_status(uuid, text, text) from public;
revoke execute on function public.admin_set_payment_status(uuid, text, text) from public;
revoke execute on function public.admin_add_order_note(uuid, text) from public;
revoke execute on function public.tc_admin_email() from public;

grant execute on function public.create_order(jsonb) to anon, authenticated;
grant execute on function public.get_public_order(uuid) to anon, authenticated;
grant execute on function public.admin_update_order_status(uuid, text, text) to authenticated;
grant execute on function public.admin_set_payment_status(uuid, text, text) to authenticated;
grant execute on function public.admin_add_order_note(uuid, text) to authenticated;
grant execute on function public.tc_admin_email() to authenticated;

-- Permisos de tabla explícitos (RLS sigue filtrando fila por fila).
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.product_variants, public.product_images, public.store_settings to anon, authenticated;
grant insert, update, delete on public.categories, public.products, public.product_variants, public.product_images to authenticated;
grant update on public.store_settings to authenticated;
grant select on public.orders, public.order_items, public.order_events, public.admin_profiles to authenticated;
-- Defensa adicional: el rol público nunca accede directo a pedidos ni administradores.
revoke all on public.orders, public.order_items, public.order_events, public.admin_profiles from anon;
revoke insert, update, delete on public.categories, public.products, public.product_variants, public.product_images, public.store_settings from anon;

-- ===================== 20261118000100_storage.sql =====================
-- Bucket público para imágenes de producto. Solo administradores suben o borran.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "admins suben imagenes de producto" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "admins actualizan imagenes de producto" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

create policy "admins borran imagenes de producto" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ===================== 20261119000000_suppliers.sql =====================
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

-- ===================== 20261120000000_purchasing.sql =====================
-- =====================================================================
-- Compras, recepción, calidad y LIBRO DE MOVIMIENTOS DE STOCK.
-- Regla: todo cambio de stock queda registrado en stock_movements.
-- =====================================================================

-- ---------- ficha ampliada de proveedores y ofertas ----------

alter table public.suppliers
  add column kind text not null default 'proveedor' check (kind in ('proveedor', 'fabricante', 'artesano')),
  add column shipping_cost integer check (shipping_cost is null or shipping_cost >= 0),
  add column commercial_terms text not null default '',
  add column warranty text not null default '';

alter table public.supplier_offers
  add column finish text not null default '',
  add column material text not null default '';

alter table public.store_settings
  add column reco_weights text not null default '40,35,15,10';

-- ---------- libro de movimientos ----------

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  qty integer not null check (qty <> 0),
  kind text not null check (kind in ('venta', 'cancelacion', 'compra', 'ajuste', 'devolucion', 'defectuoso', 'conteo', 'inicial')),
  ref_type text,
  ref_id uuid,
  note text,
  stock_after integer not null,
  idempotency_key text not null unique,
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  created_at timestamptz not null default now()
);
create index stock_movements_variant_idx on public.stock_movements (variant_id, created_at desc);

-- Única vía "oficial" para cambiar stock. Idempotente por clave.
create or replace function public.apply_stock_movement(
  p_variant uuid, p_qty integer, p_kind text, p_ref_type text, p_ref_id uuid, p_key text, p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock integer;
  v_name text;
begin
  if exists (select 1 from public.stock_movements where idempotency_key = p_key) then
    select stock into v_stock from public.product_variants where id = p_variant;
    return v_stock; -- ya aplicado: no se descuenta dos veces
  end if;

  select v.stock, p.name || ' (' || v.name || ')' into v_stock, v_name
    from public.product_variants v join public.products p on p.id = v.product_id
   where v.id = p_variant
   for update of v;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_stock + p_qty < 0 then
    raise exception 'INSUFFICIENT_STOCK: %', v_name;
  end if;

  perform set_config('tc.ledger', 'on', true);
  update public.product_variants set stock = stock + p_qty where id = p_variant;
  perform set_config('tc.ledger', 'off', true);

  insert into public.stock_movements (variant_id, qty, kind, ref_type, ref_id, note, stock_after, idempotency_key, actor_id, actor_email)
  values (p_variant, p_qty, p_kind, p_ref_type, p_ref_id, p_note, v_stock + p_qty, p_key, auth.uid(), public.tc_admin_email());
  return v_stock + p_qty;
end;
$$;
revoke execute on function public.apply_stock_movement(uuid, integer, text, text, uuid, text, text) from public, anon, authenticated;

-- Red de seguridad: cualquier cambio de stock hecho por fuera de apply_stock_movement
-- (edición en el panel, SQL editor) igual queda registrado como ajuste.
create or replace function public.tc_variant_stock_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.stock > 0 then
      insert into public.stock_movements (variant_id, qty, kind, note, stock_after, idempotency_key, actor_id, actor_email)
      values (new.id, new.stock, 'inicial', 'Stock inicial', new.stock, 'inicial:' || new.id, auth.uid(), public.tc_admin_email());
    end if;
  elsif new.stock is distinct from old.stock and coalesce(current_setting('tc.ledger', true), 'off') <> 'on' then
    insert into public.stock_movements (variant_id, qty, kind, note, stock_after, idempotency_key, actor_id, actor_email)
    values (new.id, new.stock - old.stock, 'ajuste', 'Edición manual de stock', new.stock, 'ajuste:' || gen_random_uuid(), auth.uid(), public.tc_admin_email());
  end if;
  return new;
end;
$$;
create trigger product_variants_stock_audit after insert or update of stock on public.product_variants
  for each row execute function public.tc_variant_stock_audit();

-- Ajuste manual explícito (con motivo obligatorio).
create or replace function public.admin_adjust_stock(p_variant uuid, p_qty integer, p_note text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_qty = 0 then raise exception 'INVALID_ORDER: La cantidad no puede ser cero.'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'INVALID_ORDER: Indicá el motivo del ajuste.'; end if;
  return public.apply_stock_movement(p_variant, p_qty, 'ajuste', null, null, 'ajuste:' || gen_random_uuid(), left(trim(p_note), 300));
end;
$$;

-- ---------- pedidos de clientes: ahora escriben en el libro ----------

create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_method text := payload->>'shipping_method';
  v_subtotal integer := 0;
  v_line record;
  v_variant record;
  v_lines integer;
begin
  if coalesce(length(trim(payload->>'customer_name')), 0) < 3
     or coalesce(payload->>'customer_email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
     or coalesce(length(trim(payload->>'customer_phone')), 0) < 6 then
    raise exception 'INVALID_ORDER: Datos de contacto incompletos.';
  end if;
  if v_method is null or v_method not in ('retiro', 'envio_coordinar') then
    raise exception 'INVALID_ORDER: Método de envío inválido.';
  end if;
  if v_method = 'envio_coordinar' and (
       coalesce(trim(payload->>'address_street'), '') = ''
    or coalesce(trim(payload->>'address_city'), '') = ''
    or coalesce(trim(payload->>'address_province'), '') = ''
    or coalesce(trim(payload->>'address_postal_code'), '') = '') then
    raise exception 'INVALID_ORDER: Falta la dirección de envío.';
  end if;

  select count(*) into v_lines from jsonb_array_elements(coalesce(payload->'items', '[]'::jsonb));
  if v_lines = 0 or v_lines > 30 then
    raise exception 'INVALID_ORDER: El carrito está vacío o tiene demasiados productos.';
  end if;

  insert into public.orders (
    shipping_method, customer_name, customer_email, customer_phone, customer_dni,
    address_street, address_number, address_apartment, address_city, address_province, address_postal_code,
    notes, subtotal, shipping_cost, total
  ) values (
    v_method,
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
    case when v_method = 'retiro' then 0 else null end,
    0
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

  update public.orders set subtotal = v_subtotal, total = v_subtotal where id = v_order.id;
  insert into public.order_events (order_id, type, to_value) values (v_order.id, 'creado', 'nuevo');
  return jsonb_build_object('number', v_order.number, 'public_token', v_order.public_token);
end;
$$;

create or replace function public.admin_update_order_status(p_order_id uuid, p_status text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_item record;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if p_status not in ('nuevo', 'confirmado', 'preparando', 'enviado', 'entregado', 'cancelado') then
    raise exception 'INVALID_TRANSITION: Estado inválido.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_order.status = p_status then
    raise exception 'INVALID_TRANSITION: El pedido ya tiene ese estado.';
  end if;
  if v_order.status = 'cancelado' then
    raise exception 'INVALID_TRANSITION: Un pedido cancelado no puede cambiar de estado.';
  end if;

  if p_status = 'cancelado' then
    for v_item in select variant_id, quantity from public.order_items where order_id = p_order_id and variant_id is not null loop
      perform public.apply_stock_movement(v_item.variant_id, v_item.quantity, 'cancelacion', 'order', p_order_id,
        'cancelacion:' || p_order_id || ':' || v_item.variant_id, null);
    end loop;
  end if;

  update public.orders set status = p_status where id = p_order_id;
  insert into public.order_events (order_id, type, from_value, to_value, note, actor_id, actor_email)
  values (p_order_id, 'estado', v_order.status, p_status, nullif(trim(p_note), ''), auth.uid(), public.tc_admin_email());
end;
$$;

-- ---------- fotos y muestras de proveedores (archivo en bucket privado) ----------

create table public.supplier_images (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  offer_id uuid references public.supplier_offers (id) on delete set null,
  path text not null,
  caption text not null default '',
  created_at timestamptz not null default now()
);
create index supplier_images_supplier_idx on public.supplier_images (supplier_id);

-- ---------- órdenes de compra ----------

create sequence public.purchase_order_number_seq start 1;

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique default nextval('public.purchase_order_number_seq'),
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  status text not null default 'borrador'
    check (status in ('borrador', 'enviada', 'recibida_parcial', 'recibida', 'cancelada')),
  shipping_cost integer check (shipping_cost is null or shipping_cost >= 0),
  expected_date date,
  notes text not null default '',
  sent_at timestamptz,
  received_at timestamptz,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id, created_at desc);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  offer_id uuid references public.supplier_offers (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  description text not null default '',
  qty_ordered integer not null check (qty_ordered > 0),
  unit_cost integer not null check (unit_cost >= 0),
  qty_received integer not null default 0 check (qty_received >= 0),
  qty_defective integer not null default 0 check (qty_defective >= 0),
  invoiced_unit_cost integer check (invoiced_unit_cost is null or invoiced_unit_cost >= 0),
  check (qty_received + qty_defective <= qty_ordered)
);
create index purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id);

create table public.purchase_receipts (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  receipt_key text not null unique,
  note text,
  actor_email text,
  created_at timestamptz not null default now()
);

create table public.quality_claims (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  offer_id uuid references public.supplier_offers (id) on delete set null,
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  reason text not null,
  qty integer not null default 1 check (qty > 0),
  status text not null default 'abierto' check (status in ('abierto', 'resuelto')),
  resolution text not null default '',
  actor_email text,
  created_at timestamptz not null default now()
);
create index quality_claims_supplier_idx on public.quality_claims (supplier_id);

create trigger purchase_orders_touch before update on public.purchase_orders
  for each row execute function public.tc_touch_updated_at();

-- Recepción: suma stock bueno por el libro (idempotente por receipt_key);
-- lo fallado NO entra al stock vendible y genera un reclamo de calidad.
create or replace function public.receive_purchase_order(p_po uuid, p_receipt_key text, p_lines jsonb, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.purchase_orders;
  v_receipt uuid;
  v_line record;
  v_item public.purchase_order_items;
  v_pending integer;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if exists (select 1 from public.purchase_receipts where receipt_key = p_receipt_key) then
    select status into v_po.status from public.purchase_orders where id = p_po;
    return v_po.status; -- recepción ya registrada (doble envío del formulario)
  end if;

  select * into v_po from public.purchase_orders where id = p_po for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_po.status not in ('enviada', 'recibida_parcial') then
    raise exception 'INVALID_TRANSITION: Solo se reciben órdenes enviadas.';
  end if;

  insert into public.purchase_receipts (purchase_order_id, receipt_key, note, actor_email)
  values (p_po, p_receipt_key, nullif(trim(p_note), ''), public.tc_admin_email())
  returning id into v_receipt;

  for v_line in
    select (e->>'item_id')::uuid as item_id,
           coalesce((e->>'qty_good')::integer, 0) as qty_good,
           coalesce((e->>'qty_defective')::integer, 0) as qty_defective,
           nullif(e->>'invoiced_unit_cost', '')::integer as invoiced
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) e
  loop
    if v_line.qty_good < 0 or v_line.qty_defective < 0 then
      raise exception 'INVALID_ORDER: Cantidades inválidas.';
    end if;
    continue when v_line.qty_good = 0 and v_line.qty_defective = 0 and v_line.invoiced is null;

    select * into v_item from public.purchase_order_items where id = v_line.item_id and purchase_order_id = p_po for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    if v_item.qty_received + v_item.qty_defective + v_line.qty_good + v_line.qty_defective > v_item.qty_ordered then
      raise exception 'INVALID_ORDER: Se recibe más de lo pedido en "%".', coalesce(nullif(v_item.description, ''), 'un ítem');
    end if;

    update public.purchase_order_items
       set qty_received = qty_received + v_line.qty_good,
           qty_defective = qty_defective + v_line.qty_defective,
           invoiced_unit_cost = coalesce(v_line.invoiced, invoiced_unit_cost)
     where id = v_item.id;

    if v_line.qty_good > 0 then
      if v_item.variant_id is null then
        raise exception 'INVALID_ORDER: Vinculá "%" a un producto del catálogo antes de recibirlo.', v_item.description;
      end if;
      perform public.apply_stock_movement(v_item.variant_id, v_line.qty_good, 'compra', 'purchase_order', p_po,
        'compra:' || v_receipt || ':' || v_item.id, 'OC #' || v_po.number);
    end if;

    if v_line.qty_defective > 0 then
      insert into public.quality_claims (supplier_id, offer_id, purchase_order_id, variant_id, reason, qty, actor_email)
      values (v_po.supplier_id, v_item.offer_id, p_po, v_item.variant_id,
              'Recibido con fallas en OC #' || v_po.number, v_line.qty_defective, public.tc_admin_email());
    end if;
  end loop;

  select coalesce(sum(qty_ordered - qty_received - qty_defective), 0) into v_pending
    from public.purchase_order_items where purchase_order_id = p_po;

  update public.purchase_orders
     set status = case when v_pending = 0 then 'recibida' else 'recibida_parcial' end,
         received_at = case when v_pending = 0 then now() else received_at end
   where id = p_po;

  return case when v_pending = 0 then 'recibida' else 'recibida_parcial' end;
end;
$$;

-- ---------- RLS ----------

alter table public.stock_movements enable row level security;
alter table public.supplier_images enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.purchase_receipts enable row level security;
alter table public.quality_claims enable row level security;

create policy "admins leen movimientos" on public.stock_movements for select to authenticated using (public.is_admin());
create policy "admins gestionan fotos de proveedores" on public.supplier_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins gestionan ordenes de compra" on public.purchase_orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins gestionan items de compra" on public.purchase_order_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins leen recepciones" on public.purchase_receipts for select to authenticated using (public.is_admin());
create policy "admins gestionan reclamos" on public.quality_claims
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.stock_movements, public.supplier_images, public.purchase_orders, public.purchase_order_items,
  public.purchase_receipts, public.quality_claims from anon;
grant select on public.stock_movements, public.purchase_receipts to authenticated;
grant select, insert, update, delete on public.supplier_images, public.purchase_orders, public.purchase_order_items,
  public.quality_claims to authenticated;
grant usage on sequence public.purchase_order_number_seq to authenticated;

revoke execute on function public.admin_adjust_stock(uuid, integer, text) from public;
revoke execute on function public.receive_purchase_order(uuid, text, jsonb, text) from public;
grant execute on function public.admin_adjust_stock(uuid, integer, text) to authenticated;
grant execute on function public.receive_purchase_order(uuid, text, jsonb, text) to authenticated;

-- ===================== 20261120000100_supplier_storage.sql =====================
-- Bucket PRIVADO para fotos y muestras de proveedores (solo socios).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('supplier-images', 'supplier-images', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "admins leen fotos de proveedores" on storage.objects
  for select to authenticated using (bucket_id = 'supplier-images' and public.is_admin());
create policy "admins suben fotos de proveedores" on storage.objects
  for insert to authenticated with check (bucket_id = 'supplier-images' and public.is_admin());
create policy "admins borran fotos de proveedores" on storage.objects
  for delete to authenticated using (bucket_id = 'supplier-images' and public.is_admin());

-- ===================== 20261121000000_order_protection.sql =====================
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

-- ===================== 20261121000100_cron.sql =====================
-- Programa la cancelación de impagos cada 30 minutos (pg_cron, incluido en Supabase).
-- Si la extensión no está habilitada: Database > Extensions > pg_cron.
create extension if not exists pg_cron;

select cron.schedule(
  'cancelar-impagos-48h',
  '*/30 * * * *',
  $$ select public.cancel_expired_orders(48); $$
);

-- ===================== 20261122000000_fulfillment.sql =====================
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

-- ===================== 20261130000000_pagos_envios.sql =====================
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

-- ===================== 20261130010000_seguridad_panel.sql =====================
-- =====================================================================
-- Seguridad del panel: verificación en dos pasos obligatoria.
--
-- Para leer o cambiar CUALQUIER dato del panel, la sesión tiene que haber
-- pasado el segundo paso (código de 6 dígitos de la app del celular).
-- Supabase lo marca en el token como aal = 'aal2'. Con solo la contraseña
-- (aal1) la base no muestra ni deja tocar nada.
--
-- En Supabase → Authentication → Multi-Factor: dejar "TOTP" habilitado.
-- =====================================================================

-- ¿El usuario de la sesión es socio? (sin mirar el segundo paso; solo para el ingreso)
create or replace function public.tc_is_partner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid())
$$;
revoke execute on function public.tc_is_partner() from public, anon;
grant execute on function public.tc_is_partner() to authenticated;

-- Acceso real al panel: socio Y segundo paso hecho.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.admin_profiles where user_id = auth.uid())
$$;

-- ===================== seed.sql =====================
-- Datos iniciales. Generado por scripts/generate-seed-sql.ts — no editar a mano.
-- Solo las categorías reales del negocio. Los productos se cargan desde el panel.

insert into public.categories (slug, name, description, sort_order) values
  ('mates', 'Mates', 'Mates de calabaza, madera y otros materiales.', 1),
  ('materas', 'Materas', 'Materas y bolsos para llevar el equipo de mate.', 2),
  ('yerberas', 'Yerberas', 'Yerberas y azucareras.', 3),
  ('cuchillos', 'Cuchillos', 'Cuchillos criollos y de campo.', 4),
  ('articulos-de-cuero', 'Artículos de cuero', 'Cinturones, billeteras y piezas de talabartería.', 5)
on conflict (slug) do nothing;
