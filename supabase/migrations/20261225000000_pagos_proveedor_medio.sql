-- Pagos a proveedores: con qué se pagó (efectivo, transferencia, Mercado Pago u otro),
-- para que se resten de la caja de ese medio. Los pagos ya cargados quedan como transferencia.
-- El panel anda sin esta migración: hasta correrla, todo pago a proveedor cuenta como transferencia.
alter table public.compra_pagos
  add column if not exists payment_method text not null default 'transferencia'
  check (payment_method in ('efectivo', 'transferencia', 'mercadopago', 'otro'));
