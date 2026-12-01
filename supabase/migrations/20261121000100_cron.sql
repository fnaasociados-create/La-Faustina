-- Programa la cancelación de impagos cada 30 minutos (pg_cron, incluido en Supabase).
-- Si la extensión no está habilitada: Database > Extensions > pg_cron.
create extension if not exists pg_cron;

select cron.schedule(
  'cancelar-impagos-48h',
  '*/30 * * * *',
  $$ select public.cancel_expired_orders(48); $$
);
