-- El equipo corrige un pedido: cliente, celular, para cuándo, productos (con su precio) y notas.
-- La tabla solo deja cambiar el estado; esta función revisa el permiso «pedidos» y valida igual que crear_pedido.
-- Aquí el precio lo pone el equipo (el que traía la línea, el de la lista para las nuevas, o uno acordado).

create or replace function public.editar_pedido(
  p_id uuid, p_cliente text, p_celular text, p_detalle text, p_para_cuando date,
  p_items jsonb, p_notas text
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
    notas = left(btrim(coalesce(p_notas, '')), 1000)
  where id = p_id;
  if not found then raise exception 'El pedido ya no existe.'; end if;
end;
$$;
revoke execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text) from public;
grant execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text) to authenticated;
