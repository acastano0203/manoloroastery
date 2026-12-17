-- 1) Estado de la factura de Siigo de cada lote: si se anuló o tiene notas crédito.
--    Lo escribe la Edge Function "siigo" (acción "facturas") cada vez que se consulta el historial.
alter table public.lotes
  add column if not exists siigo_venta_estado text check (siigo_venta_estado in ('Vigente', 'Parcial', 'Anulada')),
  -- Lo que queda de la factura después de las notas crédito (0 si está anulada), en la moneda de la factura.
  add column if not exists siigo_venta_saldo  numeric,
  -- Notas crédito de la factura, p. ej. "NC-1-25".
  add column if not exists siigo_notas        text;

-- 2) Borrar un lote ya enviado a Siigo (pruebas), con sus abonos y tostiones. Solo quien administra.
--    No toca Siigo: la cotización y la factura se borran o anulan allá.
create or replace function public.eliminar_lote_enviado(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.administra() then
    raise exception 'Solo un administrador puede eliminar lotes enviados a Siigo.';
  end if;
  delete from pagos where lote_id = p_id;
  delete from lotes where id = p_id;
  if not found then raise exception 'No se encontró el lote.'; end if;
end;
$$;
revoke execute on function public.eliminar_lote_enviado(uuid) from public, anon;
grant execute on function public.eliminar_lote_enviado(uuid) to authenticated;
