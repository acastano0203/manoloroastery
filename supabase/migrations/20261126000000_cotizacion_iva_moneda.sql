-- Fase 1 · Lo que se envía a cotizar en Siigo: tipo de factura, moneda, IVA y formas de pago.
-- La cotización la sigue creando Siigo (botón Enviar). Aquí solo se agregan los datos que la contadora necesita
-- para facturar. Los lotes de antes quedan en COP, sin tipo de factura y sin tarifas de IVA guardadas: siguen funcionando.

-- ---------- formas de pago ----------
-- Renombrar conserva todos los lotes y abonos que decían «Banco».
alter type public.forma_pago rename value 'Banco' to 'Bancolombia';
alter type public.forma_pago add value if not exists 'Crédito';

-- ---------- lote ----------
alter table public.lotes
  -- Qué factura hace la contadora: FV-1 (venta no electrónica) o FV-2 (factura electrónica de venta). Vacío en los de antes.
  add column if not exists tipo_factura text check (tipo_factura in ('FV-1', 'FV-2')),
  add column if not exists moneda       text not null default 'COP' check (moneda in ('COP', 'USD')),
  -- Pesos por dólar. Solo en USD.
  add column if not exists tasa_cambio  numeric(12, 2) check (tasa_cambio > 0),
  -- Tarifas de IVA vigentes al guardar (como los precios): { "torrefaccion": 19, "empaque": 19, "cafe_tostado": 5 }.
  -- Vacío en los lotes de antes: al enviarlos se usan las de la configuración.
  add column if not exists tarifas_iva  jsonb check (tarifas_iva is null or jsonb_typeof(tarifas_iva) = 'object');

alter table public.lotes drop constraint if exists lotes_tasa_usd;
alter table public.lotes add constraint lotes_tasa_usd check ((moneda = 'USD') = (tasa_cambio is not null));

-- Cada bolsa de lotes.bolsas puede llevar "tipo": "empaque" (19 %) o "cafe_tostado" (5 %). Sin tipo = empaque.

-- Un lote enviado no cambia su cobro: ahora también cuentan el tipo de factura, la moneda, la tasa y el IVA.
create or replace function public.proteger_cobro_enviado() returns trigger
language plpgsql as $$
begin
  if old.estado = 'Enviado' and (
    (new.cliente_id, new.fecha, new.cliente, new.celular, new.factura, new.tipo_doc, new.num_doc, new.correo,
     new.proceso, new.kilos, new.gramos, new.n340, new.n500, new.n2500, new.n_drip, new.bolsas_cliente, new.bolsas,
     new.precio_lb, new.precio_340, new.precio_500, new.precio_2500, new.precio_drip,
     new.tipo_factura, new.moneda, new.tasa_cambio, new.tarifas_iva)
    is distinct from
    (old.cliente_id, old.fecha, old.cliente, old.celular, old.factura, old.tipo_doc, old.num_doc, old.correo,
     old.proceso, old.kilos, old.gramos, old.n340, old.n500, old.n2500, old.n_drip, old.bolsas_cliente, old.bolsas,
     old.precio_lb, old.precio_340, old.precio_500, old.precio_2500, old.precio_drip,
     old.tipo_factura, old.moneda, old.tasa_cambio, old.tarifas_iva)
    -- El estado solo puede pasar de Enviado a Pendiente (reabrir).
    or (new.estado is distinct from old.estado and new.estado <> 'Pendiente')
  ) then
    raise exception 'Este lote ya está en contabilidad. El cobro no se puede cambiar.';
  end if;
  return new;
end;
$$;

-- ---------- configuración: tarifas de IVA ----------
-- Los precios llevan el IVA incluido; Siigo lo descuenta. En la Fase 3 pasan al catálogo de productos.
alter table public.configuracion
  add column if not exists iva_torrefaccion smallint not null default 19 check (iva_torrefaccion in (5, 19)),
  add column if not exists iva_empaque      smallint not null default 19 check (iva_empaque in (5, 19)),
  add column if not exists iva_cafe_tostado smallint not null default 5  check (iva_cafe_tostado in (5, 19)),
  -- Impuesto de Siigo (GET /v1/taxes) para cada tarifa. Vacío: el único IVA activo de esa tarifa en Siigo.
  add column if not exists siigo_iva19_id   integer check (siigo_iva19_id > 0),
  add column if not exists siigo_iva5_id    integer check (siigo_iva5_id > 0);

-- ---------- token de Siigo ----------
-- Lo guarda la Edge Function para no pedir uno en cada consulta (dura 24 h). Sin políticas: solo la llave de servicio
-- lo lee o lo escribe; ningún usuario de la app lo ve.
create table if not exists public.siigo_sesion (
  usuario    text primary key,
  token      text not null,
  vence      timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.siigo_sesion enable row level security;
revoke all on public.siigo_sesion from anon, authenticated;

notify pgrst, 'reload schema';
