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
