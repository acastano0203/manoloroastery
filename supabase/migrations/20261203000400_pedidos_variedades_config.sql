-- Variedades de café configurables y precios por variedad.
-- Configuración guarda la lista de variedades que se ofrecen en el link (por ahora Bourbon y Castillo) y los precios:
--   precios_pedido = {
--     "tostado":  { "Castillo": { "125": 0, "250": 0, "340": 0, "454": 0, "500": 0, "2500": 0 }, "Bourbon": { ... } },
--     "almendra": { "Castillo": 0, "Bourbon": 0 },          -- por kg
--     "bolsas":   { "125": 0, ..., "2500": 0 }              -- por bolsa, sin variedad
--   }
-- Se sigue leyendo el formato anterior (tostado por tamaño y almendra como un solo número) para cualquier variedad.

alter table public.configuracion
  add column if not exists variedades_pedido jsonb not null default '["Bourbon", "Castillo"]'::jsonb
    check (jsonb_typeof(variedades_pedido) = 'array' and jsonb_array_length(variedades_pedido) between 1 and 20);

-- Lo que el link público necesita saber para mostrar las opciones (sin sesión). No incluye precios.
create or replace function public.opciones_pedido()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('variedades', coalesce((select variedades_pedido from configuracion limit 1), '["Bourbon", "Castillo"]'::jsonb));
$$;
revoke execute on function public.opciones_pedido() from public;
grant execute on function public.opciones_pedido() to anon, authenticated;

-- Precio de la lista para una línea ya validada (null si no tiene). Acepta el formato nuevo y el anterior.
create or replace function public.precio_lista_pedido(lista jsonb, linea jsonb)
returns numeric
language sql immutable set search_path = public as $$
  select nullif(case linea->>'tipo'
    when 'Café en almendra' then
      case jsonb_typeof(lista->'almendra')
        when 'object' then (lista->'almendra'->>(linea->>'variedad'))::numeric
        when 'number' then (lista->>'almendra')::numeric
      end
    when 'Café tostado' then
      coalesce(
        case when jsonb_typeof(lista->'tostado'->(linea->>'variedad')) = 'object'
             then (lista->'tostado'->(linea->>'variedad')->>(linea->>'gramos'))::numeric end,
        case when jsonb_typeof(lista->'tostado'->(linea->>'gramos')) = 'number'
             then (lista->'tostado'->>(linea->>'gramos'))::numeric end)
    else (lista->'bolsas'->>(linea->>'gramos'))::numeric
  end, 0);
$$;
revoke execute on function public.precio_lista_pedido(jsonb, jsonb) from public, anon, authenticated;

-- La variedad sale de la lista de Configuración. Al editar se acepta también una que ya no esté (pedidos viejos).
create or replace function public.pedido_item(it jsonb, p_estricto boolean)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  tipo text := it->>'tipo';
  cant int := case when (it->>'cantidad') ~ '^[0-9]{1,3}$' then (it->>'cantidad')::int end;
  gramos int;
  pres text;
  variedad text := nullif(btrim(it->>'variedad'), '');
  proceso text := nullif(it->>'proceso', '');
  ofrecidas jsonb := (select variedades_pedido from configuracion limit 1);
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
    if proceso is not null and proceso not in ('Lavado', 'Natural', 'Honey') then raise exception 'Proceso no válido.'; end if;
    if variedad is not null and char_length(variedad) > 40 then raise exception 'Variedad no válida.'; end if;
    if p_estricto then
      if variedad is null or proceso is null then raise exception 'Elige la variedad y el proceso del café.'; end if;
      if not coalesce(ofrecidas ? variedad, false) then raise exception 'Esa variedad ya no está disponible.'; end if;
    end if;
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
    v_items := v_items || jsonb_build_array(linea || jsonb_build_object('precio', public.precio_lista_pedido(lista, linea)));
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
