/**
 * Horas que tiene el cliente para pagar un pedido por transferencia.
 * Pasado ese plazo sin pago confirmado, el pedido se cancela solo y el stock se libera
 * (ver supabase/migrations/20261224040000_plazo_pago_4h.sql, que programa la cancelación).
 */
export const HORAS_PARA_PAGAR = 4;
