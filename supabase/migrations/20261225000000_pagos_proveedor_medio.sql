-- Pagos a proveedores: con qué se pagó. Efectivo, transferencia, Mercado Pago u otro
-- se restan de la caja de ese medio; "inversion" (la inversión inicial de los socios) no.
-- Los pagos cargados antes del 24/12/2026 06:35 (hora de Argentina) se hicieron con la
-- inversión inicial. El panel anda sin esta migración y deduce el medio por esa misma fecha.
alter table public.compra_pagos
  add column if not exists payment_method text not null default 'transferencia';

alter table public.compra_pagos drop constraint if exists compra_pagos_payment_method_check;
alter table public.compra_pagos add constraint compra_pagos_payment_method_check
  check (payment_method in ('efectivo', 'transferencia', 'mercadopago', 'otro', 'inversion'));

update public.compra_pagos
   set payment_method = 'inversion'
 where created_at < timestamptz '2026-12-24 09:35:00+00'
   and payment_method <> 'inversion';
