-- Plazo para pagar por transferencia: 4 horas (antes 48).
-- Los pedidos web sin pago confirmado se cancelan solos y el stock vuelve.
-- Corre cada 15 minutos. El plazo en la tienda está en src/config/pagos.ts.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cancelar-impagos-48h') then
    perform cron.unschedule('cancelar-impagos-48h');
  end if;
end $$;

select cron.schedule(
  'cancelar-impagos',
  '*/15 * * * *',
  $$ select public.cancel_expired_orders(4); $$
);
