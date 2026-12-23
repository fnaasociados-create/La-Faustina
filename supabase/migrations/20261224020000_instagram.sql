-- Instagram de la tienda (Configuración > Contacto y retiro). Se muestra en el pie de la tienda.
-- Solo agrega una columna nueva: no toca datos existentes.
alter table public.store_settings add column if not exists contact_instagram text not null default '';
