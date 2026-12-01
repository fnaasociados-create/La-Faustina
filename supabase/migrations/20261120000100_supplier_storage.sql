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
