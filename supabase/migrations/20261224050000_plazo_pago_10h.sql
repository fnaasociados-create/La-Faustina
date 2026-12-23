-- Plazo para pagar por transferencia: 10 horas (antes 4).
-- Mismo nombre de tarea: cron.schedule la reemplaza. El plazo en la tienda está en src/config/pagos.ts.
select cron.schedule(
  'cancelar-impagos',
  '*/15 * * * *',
  $$ select public.cancel_expired_orders(10); $$
);
