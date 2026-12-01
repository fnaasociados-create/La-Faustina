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
