-- Vitrina: presentaciones de 125 g, 340 g y 2,5 kg en todos los cafés (Colombia lavado y Full City siguen también en 454 g).
-- Un tamaño con precio 0 se ofrece «por cotizar»: el cliente lo puede pedir y el equipo le pone el precio.
-- Un tamaño que no está en "precios" no se vende.

create or replace function public.precios_catalogo_validos(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
    where e.key not in ('125', '250', '340', '454', '500', '2500')
       or jsonb_typeof(e.value) <> 'number' or e.value::text !~ '^(0|[1-9][0-9]{0,7})$');
$$;

-- Lo que ya tiene precio se conserva.
update public.productos_catalogo set precios = '{"125": 0, "340": 0, "2500": 0}'::jsonb || precios;

-- Igual que antes, pero una línea por cotizar se guarda sin precio (null).
create or replace function public.crear_pedido(
  p_cliente text, p_celular text, p_detalle text, p_para_cuando date default null,
  p_items jsonb default '[]'::jsonb, p_notas text default '', p_entrega text default '', p_cobro jsonb default '{}'::jsonb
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
  cobro jsonb;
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
  cobro := public.pedido_cobro(coalesce(p_cobro, '{}'::jsonb));

  -- Cada línea con el precio de este momento: el de la vitrina o el de la lista de Configuración (null si no tiene).
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    linea := public.pedido_item(it, true);
    if linea ? 'producto' then
      select nullif((c.precios->>(linea->>'gramos'))::numeric, 0) into precio from productos_catalogo c where c.slug = linea->>'producto';
    else
      precio := public.precio_lista_pedido(lista, linea);
    end if;
    v_items := v_items || jsonb_build_array(linea || jsonb_build_object('precio', precio));
  end loop;

  if (select count(*) from pedidos where celular = cel and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Ya recibimos tus pedidos. Si necesitas algo más, espera unos minutos.';
  end if;
  if (select count(*) from pedidos where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Estamos recibiendo muchos pedidos. Intenta de nuevo en un rato.';
  end if;
  insert into pedidos (cliente, celular, detalle, para_cuando, items, notas, entrega, correo, pago, factura, doc_tipo, doc_num, razon_social)
  values (left(btrim(p_cliente), 80), cel, left(btrim(p_detalle), 1000), p_para_cuando, v_items,
          left(btrim(coalesce(p_notas, '')), 1000), left(btrim(coalesce(p_entrega, '')), 200),
          cobro->>'correo', cobro->>'pago', cobro->>'factura', cobro->>'docTipo', cobro->>'docNum', cobro->>'razonSocial')
  returning codigo into cod;
  return cod;
end;
$$;
revoke execute on function public.crear_pedido(text, text, text, date, jsonb, text, text, jsonb) from public;
grant execute on function public.crear_pedido(text, text, text, date, jsonb, text, text, jsonb) to anon, authenticated;
