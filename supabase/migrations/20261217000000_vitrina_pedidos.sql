-- Vitrina del link público (/pedir): catálogo con fotos y precios, forma de pago, tipo de factura y correo del cliente.
-- El precio de cada producto lo pone siempre la base de datos, nunca el navegador del cliente.

-- ---------- catálogo ----------
-- precios: { "340": 40000, "454": 38000 }  (pesos por bolsa, por tamaño en gramos). Un tamaño sin precio no se vende.
create or replace function public.precios_catalogo_validos(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
    where e.key not in ('125', '250', '340', '454', '500', '2500')
       or jsonb_typeof(e.value) <> 'number' or e.value::text !~ '^[1-9][0-9]{0,7}$');
$$;

create table public.productos_catalogo (
  slug         text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  nombre       text not null check (char_length(btrim(nombre)) between 2 and 60),
  categoria    text not null check (categoria in ('Tradicional', 'Procesos especiales', 'Varietales', 'Tostiones')),
  descripcion  text not null default '' check (char_length(descripcion) <= 400),
  notas        text not null default '' check (char_length(notas) <= 200),
  imagen       text not null default '' check (char_length(imagen) <= 300),
  precios      jsonb not null default '{}'::jsonb check (public.precios_catalogo_validos(precios)),
  activo       boolean not null default true,
  orden        int not null default 0
);

insert into public.productos_catalogo (slug, nombre, categoria, descripcion, notas, imagen, precios, orden) values
  ('colombia-lavado', 'Colombia lavado', 'Tradicional', 'Café clásico colombiano, con un perfil limpio, equilibrado y fácil de disfrutar para todo tipo de paladares.',
   'Dulzor medio, cuerpo balanceado, acidez brillante, aromas a caramelo y nuez', '/catalogo/colombia-lavado.webp', '{"340": 30000, "454": 38000}', 1),
  ('natural', 'Natural', 'Procesos especiales', 'Secado con la cereza completa, resaltando dulzores intensos y sabores frutales.',
   'Frutos rojos, mora, dulzor alto y cuerpo jugoso', '/catalogo/natural.webp', '{"340": 50000}', 2),
  ('honey', 'Descascado (Honey)', 'Procesos especiales', 'Proceso donde se seca el café con parte del mucílago, logrando un perfil más dulce y complejo.',
   'Miel, panela, acidez media y textura cremosa', '/catalogo/honey.webp', '{"340": 40000}', 3),
  ('fermentado', 'Fermentado', 'Procesos especiales', 'Café sometido a fermentaciones controladas que intensifican su perfil sensorial.',
   'Notas tropicales, vino tinto, acidez vibrante y final prolongado', '/catalogo/fermentado.webp', '{"340": 40000}', 4),
  ('gesha', 'Gesha', 'Varietales', 'Uno de los cafés más apreciados del mundo, reconocido por su elegancia y complejidad.',
   'Jazmín, bergamota, miel, acidez brillante y final floral', '/catalogo/gesha.webp', '{"340": 40000}', 5),
  ('caturro', 'Caturro', 'Varietales', 'Variedad tradicional colombiana con un perfil muy equilibrado y dulce.',
   'Chocolate, caramelo, nueces tostadas, cuerpo medio', '/catalogo/caturro.webp', '{"340": 40000}', 6),
  ('bourbon-rosado', 'Bourbon Rosado', 'Varietales', 'Variedad exótica caracterizada por su dulzor natural y sensación afrutada.',
   'Fresa, durazno, miel suave y acidez delicada', '/catalogo/bourbon-rosado.webp', '{"340": 40000}', 7),
  ('full-city', 'Full City', 'Tostiones', 'Tostión media–oscura que resalta cuerpo, dulzor y aromas tostados sin perder la esencia del grano.',
   'Chocolate amargo, caramelo oscuro, nuez y ligera madera', '/catalogo/full-city.webp', '{"340": 30000, "454": 38000}', 8);

alter table public.productos_catalogo enable row level security;
create policy "catalogo: lo ve el cliente"        on public.productos_catalogo for select to anon using (activo);
create policy "catalogo: lo ve el equipo"         on public.productos_catalogo for select to authenticated using (true);
create policy "catalogo: lo edita configuracion"  on public.productos_catalogo for update to authenticated
  using (public.tiene_permiso('configuracion')) with check (public.tiene_permiso('configuracion'));
revoke all on public.productos_catalogo from anon, authenticated;
grant select on public.productos_catalogo to anon, authenticated;
grant update (precios, activo) on public.productos_catalogo to authenticated;

-- ---------- pago, factura y correo del pedido ----------
alter table public.pedidos
  add column correo              text not null default '' check (char_length(correo) <= 120),
  add column pago                text not null default '' check (pago in ('', 'Efectivo', 'Bancolombia', 'Bold')),
  add column factura             text not null default 'Normal' check (factura in ('Normal', 'Electrónica')),
  add column doc_tipo            text not null default '' check (doc_tipo in ('', 'CC', 'NIT')),
  add column doc_num             text not null default '' check (char_length(doc_num) <= 20),
  add column razon_social        text not null default '' check (char_length(razon_social) <= 120),
  -- La anota la Edge Function «pedido-correo» cuando el correo sale.
  add column remision_enviada_at timestamptz;

-- Valida y normaliza { correo, pago, factura, docTipo, docNum, razonSocial }. Con factura electrónica los datos son obligatorios.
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
  if v_pago not in ('', 'Efectivo', 'Bancolombia', 'Bold') then raise exception 'Elige una forma de pago.'; end if;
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

-- ---------- líneas del pedido ----------
-- Un café de la vitrina lleva "producto" (slug) y "nombre"; no lleva variedad ni proceso sueltos.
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
  v_slug text := nullif(it->>'producto', '');
  prod public.productos_catalogo;
  ofrecidas jsonb := (select variedades_pedido from configuracion limit 1);
begin
  if cant is null or cant < 1 then raise exception 'Revisa las cantidades del pedido.'; end if;
  if tipo is null or tipo not in ('Café tostado', 'Café en almendra', 'Bolsas para empacar') then raise exception 'Producto no válido.'; end if;

  if tipo in ('Café tostado', 'Bolsas para empacar') then
    gramos := case when (it->>'gramos') in ('125', '250', '340', '454', '500', '2500') then (it->>'gramos')::int end;
    if gramos is null then raise exception 'Revisa los tamaños del pedido.'; end if;
  end if;

  if tipo = 'Café tostado' then
    pres := it->>'presentacion';
    if pres is null or pres not in ('Grano', 'Molido') then raise exception 'Elige si el café es en grano o molido.'; end if;
  end if;

  if v_slug is not null then
    select * into prod from productos_catalogo where slug = v_slug;
    if prod.slug is null or tipo <> 'Café tostado' then raise exception 'Producto no válido.'; end if;
    if p_estricto and (not prod.activo or not prod.precios ? gramos::text) then
      raise exception 'El café % de % g ya no está disponible. Quítalo del pedido.', prod.nombre, gramos;
    end if;
    return jsonb_build_object('tipo', tipo, 'gramos', gramos, 'presentacion', pres, 'variedad', null, 'proceso', null,
      'cantidad', cant, 'producto', prod.slug, 'nombre', prod.nombre);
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

-- ---------- crear y editar (ganan p_cobro) ----------
drop function if exists public.crear_pedido(text, text, text, date, jsonb, text, text);
drop function if exists public.editar_pedido(uuid, text, text, text, date, jsonb, text, text);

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
      select (c.precios->>(linea->>'gramos'))::numeric into precio from productos_catalogo c where c.slug = linea->>'producto';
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

-- p_cobro null: deja el pago, la factura y el correo como estaban.
create or replace function public.editar_pedido(
  p_id uuid, p_cliente text, p_celular text, p_detalle text, p_para_cuando date,
  p_items jsonb, p_notas text, p_entrega text default '', p_cobro jsonb default null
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
revoke execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text, jsonb) from public, anon;
grant execute on function public.editar_pedido(uuid, text, text, text, date, jsonb, text, text, jsonb) to authenticated;
