-- Envío de los pedidos del link público. Siempre se agrega $15.000; el equipo decide luego si lo cobra (lo pone en 0).
-- Entrega vacía no es "lo recoge": el centro de tostión ya conoce la dirección del cliente.
-- Los pedidos de antes quedan en 0 para no cambiar sus totales.
alter table public.pedidos add column envio integer not null default 0 check (envio >= 0 and envio <= 10000000);
alter table public.pedidos alter column envio set default 15000;
-- crear_pedido no recibe el envío: lo pone el default, el cliente no lo puede cambiar.

-- Igual a la de 20261217000000, con el envío (null: no lo cambia).
drop function if exists public.editar_pedido(uuid, text, text, text, date, jsonb, text, text, jsonb);
create or replace function public.editar_pedido(
  p_id uuid, p_cliente text, p_celular text, p_detalle text, p_para_cuando date,
  p_items jsonb, p_notas text, p_entrega text default '', p_cobro jsonb default null, p_envio integer default null
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  cel text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_items jsonb := '[]'::jsonb;
  it jsonb;
  precio numeric;
  cobro jsonb;
begin
  if not public.tiene_permiso('pedidos') then raise exception 'No tienes permiso para editar pedidos.'; end if;
  if cel ~ '^57[0-9]{10}$' then cel := substr(cel, 3); end if;
  if char_length(btrim(coalesce(p_cliente, ''))) < 2 then raise exception 'Escribe el nombre del cliente.'; end if;
  if cel !~ '^3[0-9]{9}$' then raise exception 'El celular debe tener 10 dígitos y empezar por 3.'; end if;
  if char_length(btrim(coalesce(p_detalle, ''))) < 3 then raise exception 'El pedido debe tener al menos un producto o una nota.'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then
    raise exception 'El pedido tiene demasiados productos.';
  end if;
  if p_envio is not null and (p_envio < 0 or p_envio > 10000000) then raise exception 'Revisa el valor del envío.'; end if;
  if p_cobro is not null then cobro := public.pedido_cobro(p_cobro); end if;

  -- Aquí el precio lo pone el equipo.
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    precio := case when jsonb_typeof(it->'precio') = 'number' and (it->>'precio')::numeric > 0
                   then round((it->>'precio')::numeric) end;
    v_items := v_items || jsonb_build_array(public.pedido_item(it, false) || jsonb_build_object('precio', precio));
  end loop;

  update pedidos set
    cliente = left(btrim(p_cliente), 80),
    celular = cel,
    detalle = left(btrim(p_detalle), 1000),
    para_cuando = p_para_cuando,
    items = v_items,
    notas = left(btrim(coalesce(p_notas, '')), 1000),
    entrega = left(btrim(coalesce(p_entrega, '')), 200),
    envio = coalesce(p_envio, envio),
    correo = coalesce(cobro->>'correo', correo),
    pago = coalesce(cobro->>'pago', pago),
    factura = coalesce(cobro->>'factura', factura),
    doc_tipo = coalesce(cobro->>'docTipo', doc_tipo),
    doc_num = coalesce(cobro->>'docNum', doc_num),
    razon_social = coalesce(cobro->>'razonSocial', razon_social)
  where id = p_id;
  if not found then raise exception 'El pedido ya no existe.'; end if;
end;
$$;
revoke execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text, jsonb, integer) from public, anon;
grant execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text, jsonb, integer) to authenticated;

-- Igual a la de 20261217000400: el envío cobrado también entra a la caja (solo si los productos tienen valor,
-- como en el total de la app: sin precios el pedido sigue por cotizar).
create or replace function public.caja_desde_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  productos numeric := coalesce((select sum((i->>'cantidad')::numeric * coalesce((i->>'precio')::numeric, 0)) from jsonb_array_elements(new.items) i), 0);
begin
  perform public.caja_sincronizar(null, new.id,
    new.estado = 'Despachado' and new.pago in ('Efectivo', 'Nequi'),
    (coalesce(new.despachado_at, now()) at time zone 'America/Bogota')::date,
    'Pedido ' || new.codigo || ' · ' || new.cliente,
    case when productos > 0 then productos + new.envio else 0 end,
    new.pago);
  return null;
end;
$$;
revoke execute on function public.caja_desde_pedido() from public, anon, authenticated;

notify pgrst, 'reload schema';
