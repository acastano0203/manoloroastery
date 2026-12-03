-- Sitio de entrega del pedido (opcional): lo escribe el cliente en el link y el equipo lo puede corregir.

alter table public.pedidos
  add column if not exists entrega text not null default '' check (char_length(entrega) <= 200);

-- Las funciones ganan el parámetro p_entrega: se quitan las versiones anteriores.
drop function if exists public.crear_pedido(text, text, text, date, jsonb, text);
drop function if exists public.editar_pedido(uuid, text, text, text, date, jsonb, text);

create or replace function public.crear_pedido(
  p_cliente text, p_celular text, p_detalle text, p_para_cuando date default null,
  p_items jsonb default '[]'::jsonb, p_notas text default '', p_entrega text default ''
)
returns text
language plpgsql security definer set search_path = public as $$
declare
  cel text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  hoy date := (now() at time zone 'America/Bogota')::date;
  lista jsonb := (select precios_pedido from configuracion limit 1);
  v_items jsonb := '[]'::jsonb;
  it jsonb;
  tipo text;
  gramos int;
  pres text;
  cant int;
  precio numeric;
  cod text;
begin
  if cel ~ '^57[0-9]{10}$' then cel := substr(cel, 3); end if;
  if char_length(btrim(coalesce(p_cliente, ''))) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if cel !~ '^3[0-9]{9}$' then raise exception 'Escribe un celular de 10 dígitos que empiece por 3.'; end if;
  if char_length(btrim(coalesce(p_detalle, ''))) < 3 then raise exception 'Agrega un café o cuéntanos qué necesitas.'; end if;
  if p_para_cuando is not null and (p_para_cuando < hoy or p_para_cuando > hoy + 90) then
    raise exception 'La fecha debe ser de hoy en adelante (máximo 3 meses).';
  end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then
    raise exception 'El pedido tiene demasiados productos.';
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    tipo := it->>'tipo';
    cant := case when (it->>'cantidad') ~ '^[0-9]{1,3}$' then (it->>'cantidad')::int end;
    if cant is null or cant < 1 then raise exception 'Revisa las cantidades del pedido.'; end if;
    if tipo = 'Café en almendra' then
      gramos := null; pres := null;
      precio := nullif((lista->>'almendra')::numeric, 0);
    elsif tipo in ('Café tostado', 'Bolsas para empacar') then
      gramos := case when (it->>'gramos') in ('125', '250', '340', '500', '2500') then (it->>'gramos')::int end;
      if gramos is null then raise exception 'Revisa los tamaños del pedido.'; end if;
      if tipo = 'Café tostado' then
        pres := it->>'presentacion';
        if pres is null or pres not in ('Grano', 'Molido') then raise exception 'Elige si el café es en grano o molido.'; end if;
        precio := nullif((lista->'tostado'->>gramos::text)::numeric, 0);
      else
        pres := null;
        precio := nullif((lista->'bolsas'->>gramos::text)::numeric, 0);
      end if;
    else
      raise exception 'Producto no válido.';
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'tipo', tipo, 'gramos', gramos, 'presentacion', pres, 'cantidad', cant, 'precio', precio));
  end loop;

  if (select count(*) from pedidos where celular = cel and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Ya recibimos tus pedidos. Si necesitas algo más, espera unos minutos.';
  end if;
  if (select count(*) from pedidos where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Estamos recibiendo muchos pedidos. Intenta de nuevo en un rato.';
  end if;
  insert into pedidos (cliente, celular, detalle, para_cuando, items, notas, entrega)
  values (left(btrim(p_cliente), 80), cel, left(btrim(p_detalle), 1000), p_para_cuando, v_items, left(btrim(coalesce(p_notas, '')), 1000), left(btrim(coalesce(p_entrega, '')), 200))
  returning codigo into cod;
  return cod;
end;
$$;
revoke execute on function public.crear_pedido(text, text, text, date, jsonb, text, text) from public;
grant execute on function public.crear_pedido(text, text, text, date, jsonb, text, text) to anon, authenticated;

create or replace function public.editar_pedido(
  p_id uuid, p_cliente text, p_celular text, p_detalle text, p_para_cuando date,
  p_items jsonb, p_notas text, p_entrega text default ''
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  cel text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_items jsonb := '[]'::jsonb;
  it jsonb;
  tipo text;
  gramos int;
  pres text;
  cant int;
  precio numeric;
begin
  if not public.tiene_permiso('pedidos') then raise exception 'No tienes permiso para editar pedidos.'; end if;
  if cel ~ '^57[0-9]{10}$' then cel := substr(cel, 3); end if;
  if char_length(btrim(coalesce(p_cliente, ''))) < 2 then raise exception 'Escribe el nombre del cliente.'; end if;
  if cel !~ '^3[0-9]{9}$' then raise exception 'El celular debe tener 10 dígitos y empezar por 3.'; end if;
  if char_length(btrim(coalesce(p_detalle, ''))) < 3 then raise exception 'El pedido debe tener al menos un producto o una nota.'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 30 then
    raise exception 'El pedido tiene demasiados productos.';
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    tipo := it->>'tipo';
    cant := case when (it->>'cantidad') ~ '^[0-9]{1,3}$' then (it->>'cantidad')::int end;
    if cant is null or cant < 1 then raise exception 'Revisa las cantidades del pedido.'; end if;
    precio := case when jsonb_typeof(it->'precio') = 'number' and (it->>'precio')::numeric > 0
                   then round((it->>'precio')::numeric) end;
    if tipo = 'Café en almendra' then
      gramos := null; pres := null;
    elsif tipo in ('Café tostado', 'Bolsas para empacar') then
      gramos := case when (it->>'gramos') in ('125', '250', '340', '500', '2500') then (it->>'gramos')::int end;
      if gramos is null then raise exception 'Revisa los tamaños del pedido.'; end if;
      if tipo = 'Café tostado' then
        pres := it->>'presentacion';
        if pres is null or pres not in ('Grano', 'Molido') then raise exception 'Elige si el café es en grano o molido.'; end if;
      else
        pres := null;
      end if;
    else
      raise exception 'Producto no válido.';
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'tipo', tipo, 'gramos', gramos, 'presentacion', pres, 'cantidad', cant, 'precio', precio));
  end loop;

  update pedidos set
    cliente = left(btrim(p_cliente), 80),
    celular = cel,
    detalle = left(btrim(p_detalle), 1000),
    para_cuando = p_para_cuando,
    items = v_items,
    notas = left(btrim(coalesce(p_notas, '')), 1000),
    entrega = left(btrim(coalesce(p_entrega, '')), 200)
  where id = p_id;
  if not found then raise exception 'El pedido ya no existe.'; end if;
end;
$$;
revoke execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text) from public;
grant execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text) to authenticated;
