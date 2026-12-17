-- Caja menor: lo que se cobra en efectivo o por Nequi, y los gastos que se pagan con esa plata.
--   · Cada lote entregado y cada pedido despachado que se pagó en Efectivo o Nequi entra solo como ingreso.
--     Bancolombia, Bold y Crédito no entran.
--   · Los gastos (y otros ingresos) se escriben a mano. Todo se puede corregir o eliminar sin tocar el lote ni el pedido.

-- ---------- Nequi como forma de pago ----------
-- Nota: el valor nuevo no se puede usar en esta misma transacción; por eso abajo se compara como texto.
alter type public.forma_pago add value if not exists 'Nequi';

alter table public.pedidos drop constraint if exists pedidos_pago_check;
alter table public.pedidos add constraint pedidos_pago_check check (pago in ('', 'Efectivo', 'Nequi', 'Bancolombia', 'Bold'));

-- Igual a la de 20261217000000, con Nequi.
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
  if v_pago not in ('', 'Efectivo', 'Nequi', 'Bancolombia', 'Bold') then raise exception 'Elige una forma de pago.'; end if;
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

-- ---------- permiso ----------
alter table public.rol_permisos drop constraint if exists rol_permisos_permiso_check;
alter table public.rol_permisos add constraint rol_permisos_permiso_check
  check (permiso in ('tablero', 'nuevo_lote', 'curvas', 'historial', 'clientes', 'configuracion', 'reportes', 'administracion', 'pedidos', 'caja'));

-- ---------- movimientos ----------
create table public.caja_menor (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('Ingreso', 'Gasto')),
  fecha         date not null default (now() at time zone 'America/Bogota')::date,
  concepto      text not null check (char_length(btrim(concepto)) between 2 and 200),
  -- Pesos, sin centavos.
  valor         bigint not null check (valor > 0 and valor <= 1000000000000),
  metodo        text not null check (metodo in ('Efectivo', 'Nequi')),
  -- De dónde salió el ingreso, si entró solo. Si se borra el lote o el pedido, se va con él.
  lote_id       uuid unique references public.lotes (id) on delete cascade,
  pedido_id     uuid unique references public.pedidos (id) on delete cascade,
  -- Alguien lo corrigió a mano: los cambios del lote o del pedido ya no lo pisan.
  editado       boolean not null default false,
  -- Los que entraron solos no se borran de verdad: si no, volverían a entrar con el próximo cambio del lote.
  eliminado_at  timestamptz,
  user_id       uuid references auth.users (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint caja_menor_origen check ((lote_id is null or pedido_id is null) and (tipo = 'Ingreso' or (lote_id is null and pedido_id is null)))
);
create index caja_menor_fecha on public.caja_menor (fecha desc, created_at desc);
create trigger caja_menor_updated_at before update on public.caja_menor
  for each row execute function public.tocar_updated_at();

-- Lo que cambia una persona queda marcado; lo que cambian las funciones de abajo (security definer), no.
create or replace function public.caja_marcar_editado() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then new.editado := true; end if;
  return new;
end;
$$;
create trigger caja_menor_editado before update on public.caja_menor
  for each row execute function public.caja_marcar_editado();

alter table public.caja_menor enable row level security;
create policy "caja: ve"      on public.caja_menor for select to authenticated using (public.tiene_permiso('caja'));
create policy "caja: crea"    on public.caja_menor for insert to authenticated with check (public.tiene_permiso('caja'));
create policy "caja: edita"   on public.caja_menor for update to authenticated using (public.tiene_permiso('caja')) with check (public.tiene_permiso('caja'));
create policy "caja: elimina" on public.caja_menor for delete to authenticated
  using (public.tiene_permiso('caja') and lote_id is null and pedido_id is null);
revoke all on public.caja_menor from anon, authenticated;
grant select, delete on public.caja_menor to authenticated;
grant insert (tipo, fecha, concepto, valor, metodo) on public.caja_menor to authenticated;
grant update (fecha, concepto, valor, metodo, eliminado_at) on public.caja_menor to authenticated;

-- ---------- ingresos que entran solos ----------
-- Deja el ingreso de un lote o de un pedido como debe estar: lo crea, lo actualiza o (p_entra = false) lo quita.
create or replace function public.caja_sincronizar(
  p_lote uuid, p_pedido uuid, p_entra boolean, p_fecha date, p_concepto text, p_valor numeric, p_metodo text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(p_entra, false) or coalesce(round(p_valor), 0) <= 0 then
    delete from caja_menor where lote_id = p_lote or pedido_id = p_pedido;
    return;
  end if;
  if exists (select 1 from caja_menor where lote_id = p_lote or pedido_id = p_pedido) then
    update caja_menor set fecha = p_fecha, concepto = left(p_concepto, 200), valor = round(p_valor), metodo = p_metodo
    where (lote_id = p_lote or pedido_id = p_pedido) and not editado and eliminado_at is null
      and (fecha, concepto, valor, metodo) is distinct from (p_fecha, left(p_concepto, 200), round(p_valor)::bigint, p_metodo);
  else
    insert into caja_menor (tipo, fecha, concepto, valor, metodo, lote_id, pedido_id)
    values ('Ingreso', p_fecha, left(p_concepto, 200), round(p_valor), p_metodo, p_lote, p_pedido);
  end if;
end;
$$;
revoke execute on function public.caja_sincronizar(uuid, uuid, boolean, date, text, numeric, text) from public, anon, authenticated;

-- El mismo cobro de la app (calcularCobro): libras del café tostado (o en almendra) por su precio, más bolsas y drips.
create or replace function public.total_lote(l public.lotes) returns numeric
language sql immutable as $$
  select round(coalesce(nullif(l.gramos_tostado, 0), l.gramos, 0)::numeric / 500 * l.precio_lb
    + l.n340 * l.precio_340 + l.n500 * l.precio_500 + l.n2500 * l.precio_2500 + l.n_drip * l.precio_drip
    + coalesce((select sum((b->>'cantidad')::numeric * (b->>'precio')::numeric) from jsonb_array_elements(l.bolsas) b), 0));
$$;
revoke execute on function public.total_lote(public.lotes) from public, anon, authenticated;

create or replace function public.caja_desde_lote() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.caja_sincronizar(new.id, null,
    new.etapa::text = 'Entregado' and new.pago::text in ('Efectivo', 'Nequi') and new.siigo_venta_estado is distinct from 'Anulada',
    coalesce((new.entregado_at at time zone 'America/Bogota')::date, new.fecha),
    'Lote ' || new.codigo || ' · ' || new.cliente, public.total_lote(new), new.pago::text);
  return null;
end;
$$;
create trigger lotes_caja_menor after insert or update on public.lotes
  for each row execute function public.caja_desde_lote();

create or replace function public.caja_desde_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.caja_sincronizar(null, new.id,
    new.estado = 'Despachado' and new.pago in ('Efectivo', 'Nequi'),
    (coalesce(new.despachado_at, now()) at time zone 'America/Bogota')::date,
    'Pedido ' || new.codigo || ' · ' || new.cliente,
    (select sum((i->>'cantidad')::numeric * coalesce((i->>'precio')::numeric, 0)) from jsonb_array_elements(new.items) i),
    new.pago);
  return null;
end;
$$;
create trigger pedidos_caja_menor after insert or update on public.pedidos
  for each row execute function public.caja_desde_pedido();

revoke execute on function public.caja_desde_lote() from public, anon, authenticated;
revoke execute on function public.caja_desde_pedido() from public, anon, authenticated;

-- ---------- lo que ya se cobró ----------
select public.caja_sincronizar(l.id, null, true, coalesce((l.entregado_at at time zone 'America/Bogota')::date, l.fecha),
  'Lote ' || l.codigo || ' · ' || l.cliente, public.total_lote(l), l.pago::text)
from public.lotes l
where l.etapa::text = 'Entregado' and l.pago::text = 'Efectivo' and l.siigo_venta_estado is distinct from 'Anulada';

select public.caja_sincronizar(null, p.id, true, (coalesce(p.despachado_at, now()) at time zone 'America/Bogota')::date,
  'Pedido ' || p.codigo || ' · ' || p.cliente,
  (select sum((i->>'cantidad')::numeric * coalesce((i->>'precio')::numeric, 0)) from jsonb_array_elements(p.items) i), p.pago)
from public.pedidos p
where p.estado = 'Despachado' and p.pago = 'Efectivo';

alter publication supabase_realtime add table public.caja_menor;
notify pgrst, 'reload schema';
