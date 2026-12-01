-- Datos iniciales. Generado por scripts/generate-seed-sql.ts — no editar a mano.
-- Solo las categorías reales del negocio. Los productos se cargan desde el panel.

insert into public.categories (slug, name, description, sort_order) values
  ('mates', 'Mates', 'Mates de calabaza, madera y otros materiales.', 1),
  ('materas', 'Materas', 'Materas y bolsos para llevar el equipo de mate.', 2),
  ('yerberas', 'Yerberas', 'Yerberas y azucareras.', 3),
  ('cuchillos', 'Cuchillos', 'Cuchillos criollos y de campo.', 4),
  ('articulos-de-cuero', 'Artículos de cuero', 'Cinturones, billeteras y piezas de talabartería.', 5)
on conflict (slug) do nothing;
