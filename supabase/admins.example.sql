-- Alta de los socios como administradores del panel.
--
-- 1. En Supabase: Authentication > Users > "Add user" > "Create new user"
--    Cargá el email de cada socio, una contraseña y tildá "Auto Confirm User".
--    (Cada socio después puede cambiar su contraseña.)
-- 2. Authentication > Sign In / Providers: desactivá "Allow new users to sign up"
--    para que nadie más pueda registrarse.
--    Authentication > Providers > Email (o Policies): contraseña mínima de 12 caracteres
--    y "Prevent use of leaked passwords" activado.
--    Authentication > Multi-Factor: TOTP habilitado (el panel exige el código del celular).
-- 3. Reemplazá los emails y nombres de abajo y ejecutá este script en el SQL Editor.

insert into public.admin_profiles (user_id, email, display_name)
select id, email, v.display_name
from auth.users u
join (values
  ('socio1@ejemplo.com', 'Nombre Socio 1'),
  ('socio2@ejemplo.com', 'Nombre Socio 2'),
  ('socio3@ejemplo.com', 'Nombre Socio 3')
) as v(email, display_name) on v.email = u.email
on conflict (user_id) do update set display_name = excluded.display_name;

-- Verificar:
select * from public.admin_profiles;

-- Para quitar el acceso a alguien:
-- delete from public.admin_profiles where email = 'quien@ejemplo.com';
