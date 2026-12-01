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
