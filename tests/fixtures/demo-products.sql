-- Productos FICTICIOS para los tests. Generado por scripts/generate-seed-sql.ts — no editar a mano.
-- NO cargar en producción.

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-mate-calabaza', 'DEMO Mate de calabaza', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, true, true from public.categories where slug = 'mates'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Chico', 'DEMO-01-1', 1000000, null::integer, 8, 0), ('Grande', 'DEMO-01-2', 1500000, null::integer, 3, 1)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-mate-calabaza' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-mate-madera', 'DEMO Mate de madera', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, false, true from public.categories where slug = 'mates'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Único', 'DEMO-02-1', 800000, null::integer, 0, 0)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-mate-madera' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-matera-cuero', 'DEMO Matera de cuero', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, true, true from public.categories where slug = 'materas'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Marrón', 'DEMO-03-1', 4000000, 4500000, 4, 0), ('Negra', 'DEMO-03-2', 4000000, null::integer, 2, 1)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-matera-cuero' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-matera-lona', 'DEMO Matera de lona y cuero', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, false, true from public.categories where slug = 'materas'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Única', 'DEMO-04-1', 2500000, null::integer, 6, 0)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-matera-lona' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-yerbera-cuero', 'DEMO Yerbera forrada en cuero', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, true, true from public.categories where slug = 'yerberas'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Yerbera', 'DEMO-05-1', 1200000, null::integer, 10, 0), ('Set yerbera y azucarera', 'DEMO-05-2', 2000000, null::integer, 5, 1)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-yerbera-cuero' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-yerbera-madera', 'DEMO Yerbera de madera', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, false, true from public.categories where slug = 'yerberas'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Única', 'DEMO-06-1', 900000, null::integer, 7, 0)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-yerbera-madera' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-cuchillo-criollo', 'DEMO Cuchillo criollo', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, true, true from public.categories where slug = 'cuchillos'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Hoja 14 cm', 'DEMO-07-1', 3000000, null::integer, 3, 0), ('Hoja 18 cm', 'DEMO-07-2', 3800000, null::integer, 1, 1)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-cuchillo-criollo' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-cuchillo-campo', 'DEMO Cuchillo de campo con vaina', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, false, true from public.categories where slug = 'cuchillos'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Único', 'DEMO-08-1', 2200000, null::integer, 5, 0)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-cuchillo-campo' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-cinturon-cuero', 'DEMO Cinturón de cuero', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, true, true from public.categories where slug = 'articulos-de-cuero'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Talle 90', 'DEMO-09-1', 1800000, null::integer, 4, 0), ('Talle 100', 'DEMO-09-2', 1800000, null::integer, 6, 1), ('Talle 110', 'DEMO-09-3', 1800000, null::integer, 0, 2)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-cinturon-cuero' on conflict (sku) do nothing;

insert into public.products (slug, name, description, category_id, featured, is_demo)
select 'demo-billetera-cuero', 'DEMO Billetera de cuero', 'Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.', id, false, true from public.categories where slug = 'articulos-de-cuero'
on conflict (slug) do nothing;
insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)
select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,
  (values ('Marrón', 'DEMO-10-1', 1400000, null::integer, 9, 0)) as v(name, sku, price, compare_at_price, stock, sort_order)
where p.slug = 'demo-billetera-cuero' on conflict (sku) do nothing;
