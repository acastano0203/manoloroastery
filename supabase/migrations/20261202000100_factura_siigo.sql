-- Factura de venta que hizo la contadora en Siigo a partir de la cotización del lote.
-- Siigo no enlaza la factura con la cotización: la Edge Function "siigo" (acción "facturas") toma la última factura
-- del cliente creada después de enviar la cotización, y la anota aquí para no volver a consultarla.
alter table public.lotes
  add column if not exists siigo_venta_id text,
  add column if not exists siigo_venta    text;
