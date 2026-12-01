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
