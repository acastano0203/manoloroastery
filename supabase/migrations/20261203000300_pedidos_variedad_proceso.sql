-- Pedidos: variedad (Bourbon, Castillo) y proceso (Lavado, Natural, Honey) del café, y el tamaño de 454 g (1 lb).
-- La validación de cada línea pasa a una sola función (pedido_item) que usan crear_pedido y editar_pedido.

-- Valida y normaliza una línea del pedido (sin precio). Lanza el error que ve el cliente o el equipo.
-- p_estricto: al crear se exige variedad y proceso en el café; al editar no (los pedidos de antes no los tienen).
create or replace function public.pedido_item(it jsonb, p_estricto boolean)
returns jsonb
language plpgsql immutable set search_path = public as $$
declare
  tipo text := it->>'tipo';
  cant int := case when (it->>'cantidad') ~ '^[0-9]{1,3}$' then (it->>'cantidad')::int end;
  gramos int;
  pres text;
  variedad text := nullif(it->>'variedad', '');
  proceso text := nullif(it->>'proceso', '');
begin
  if cant is null or cant < 1 then raise exception 'Revisa las cantidades del pedido.'; end if;
  if tipo not in ('Café tostado', 'Café en almendra', 'Bolsas para empacar') then raise exception 'Producto no válido.'; end if;

  if tipo in ('Café tostado', 'Bolsas para empacar') then
    gramos := case when (it->>'gramos') in ('125', '250', '340', '454', '500', '2500') then (it->>'gramos')::int end;
    if gramos is null then raise exception 'Revisa los tamaños del pedido.'; end if;
  end if;

  if tipo = 'Café tostado' then
    pres := it->>'presentacion';
    if pres is null or pres not in ('Grano', 'Molido') then raise exception 'Elige si el café es en grano o molido.'; end if;
  end if;

  if tipo = 'Bolsas para empacar' then
    variedad := null; proceso := null;
  else
    if variedad is not null and variedad not in ('Bourbon', 'Castillo') then raise exception 'Variedad no válida.'; end if;
    if proceso is not null and proceso not in ('Lavado', 'Natural', 'Honey') then raise exception 'Proceso no válido.'; end if;
    if p_estricto and (variedad is null or proceso is null) then raise exception 'Elige la variedad y el proceso del café.'; end if;
  end if;

  return jsonb_build_object('tipo', tipo, 'gramos', gramos, 'presentacion', pres,
    'variedad', variedad, 'proceso', proceso, 'cantidad', cant);
end;
$$;
revoke execute on function public.pedido_item(jsonb, boolean) from public, anon, authenticated;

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
  linea jsonb;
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

  -- Cada línea con el precio de la lista de Configuración de este momento (null si no tiene).
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    linea := public.pedido_item(it, true);
    precio := nullif(case linea->>'tipo'
      when 'Café en almendra' then (lista->>'almendra')::numeric
      when 'Café tostado' then (lista->'tostado'->>(linea->>'gramos'))::numeric
      else (lista->'bolsas'->>(linea->>'gramos'))::numeric
    end, 0);
    v_items := v_items || jsonb_build_array(linea || jsonb_build_object('precio', precio));
  end loop;

  if (select count(*) from pedidos where celular = cel and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Ya recibimos tus pedidos. Si necesitas algo más, espera unos minutos.';
  end if;
  if (select count(*) from pedidos where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Estamos recibiendo muchos pedidos. Intenta de nuevo en un rato.';
  end if;
  insert into pedidos (cliente, celular, detalle, para_cuando, items, notas, entrega)
  values (left(btrim(p_cliente), 80), cel, left(btrim(p_detalle), 1000), p_para_cuando, v_items,
          left(btrim(coalesce(p_notas, '')), 1000), left(btrim(coalesce(p_entrega, '')), 200))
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
    entrega = left(btrim(coalesce(p_entrega, '')), 200)
  where id = p_id;
  if not found then raise exception 'El pedido ya no existe.'; end if;
end;
$$;
revoke execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text) from public;
grant execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text) to authenticated;
