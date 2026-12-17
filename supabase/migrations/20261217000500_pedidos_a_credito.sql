-- Pedidos a crédito. Igual que en los lotes, no entran a la caja menor.
alter table public.pedidos drop constraint if exists pedidos_pago_check;
alter table public.pedidos add constraint pedidos_pago_check check (pago in ('', 'Efectivo', 'Nequi', 'Bancolombia', 'Bold', 'Crédito'));

-- Igual a la de 20261217000400, con Crédito.
create or replace function public.pedido_cobro(c jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  v_correo text := lower(btrim(coalesce(c->>'correo', '')));
  v_pago text := coalesce(c->>'pago', '');
  v_factura text := coalesce(nullif(c->>'factura', ''), 'Normal');
  v_tipo text := coalesce(c->>'docTipo', '');
  v_num text := regexp_replace(coalesce(c->>'docNum', ''), '[.\s]', '', 'g');
  v_razon text := left(btrim(coalesce(c->>'razonSocial', '')), 120);
begin
  if v_correo <> '' and (char_length(v_correo) > 120 or v_correo !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$') then
    raise exception 'Revisa el correo.';
  end if;
  if v_pago not in ('', 'Efectivo', 'Nequi', 'Bancolombia', 'Bold', 'Crédito') then raise exception 'Elige una forma de pago.'; end if;
  if v_factura not in ('Normal', 'Electrónica') then raise exception 'Elige el tipo de factura.'; end if;
  if v_factura = 'Normal' then
    v_tipo := ''; v_num := ''; v_razon := '';
  else
    if v_tipo not in ('CC', 'NIT') then raise exception 'Elige el tipo de documento para la factura electrónica.'; end if;
    if v_num !~ '^[0-9]{5,12}(-[0-9])?$' then raise exception 'Revisa el número de documento para la factura electrónica.'; end if;
    if char_length(v_razon) < 2 then raise exception 'Escribe el nombre o la razón social para la factura electrónica.'; end if;
    if v_correo = '' then raise exception 'La factura electrónica necesita un correo.'; end if;
  end if;
  return jsonb_build_object('correo', v_correo, 'pago', v_pago, 'factura', v_factura,
    'docTipo', v_tipo, 'docNum', v_num, 'razonSocial', v_razon);
end;
$$;
revoke execute on function public.pedido_cobro(jsonb) from public, anon, authenticated;

