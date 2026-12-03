-- Pedidos con productos y precios.
-- El cliente arma el pedido con botones (café tostado por tamaño y grano/molido, café en almendra por kg y bolsas
-- para empacar por tamaño). Cada línea se guarda con el precio de la lista de Configuración al momento del pedido,
-- así un cambio de precios no cambia los pedidos que ya llegaron. El cliente no ve los precios.

-- ---------- lista de precios (Configuración) ----------
-- { "tostado": { "125": 0, "250": 0, ... }, "almendra": 0, "bolsas": { "125": 0, ... } }  (pesos, IVA incluido)
alter table public.configuracion
  add column if not exists precios_pedido jsonb not null
    default '{"tostado": {}, "almendra": 0, "bolsas": {}}'::jsonb
    check (jsonb_typeof(precios_pedido) = 'object');

-- ---------- productos del pedido ----------
-- items: [{ "tipo", "gramos", "presentacion", "cantidad", "precio" }]  (precio por unidad / bolsa / kg; null = sin precio)
-- notas: lo que escribió el cliente aparte. "detalle" sigue siendo el texto completo (para el WhatsApp y los de antes).
alter table public.pedidos
  add column if not exists items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  add column if not exists notas text not null default '' check (char_length(notas) <= 1000);

drop function if exists public.crear_pedido(text, text, text, date);

create or replace function public.crear_pedido(
  p_cliente text, p_celular text, p_detalle text, p_para_cuando date default null,
  p_items jsonb default '[]'::jsonb, p_notas text default ''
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
  insert into pedidos (cliente, celular, detalle, para_cuando, items, notas)
  values (left(btrim(p_cliente), 80), cel, left(btrim(p_detalle), 1000), p_para_cuando, v_items, left(btrim(coalesce(p_notas, '')), 1000))
  returning codigo into cod;
  return cod;
end;
$$;
revoke execute on function public.crear_pedido(text, text, text, date, jsonb, text) from public;
grant execute on function public.crear_pedido(text, text, text, date, jsonb, text) to anon, authenticated;
